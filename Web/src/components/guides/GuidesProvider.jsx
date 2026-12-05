'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { useUser } from '@/context/UserContext';
import useGuidedTour from '@/hooks/useGuidedTour';
import { guideScreen, stepsForGuide } from '@/config/guides';
import { claimGuideWelcome } from '@/services/guideProgressService';

const GuidesContext = createContext(null);
export const useGuides = () => useContext(GuidesContext);
const statusLabels = { not_started: 'Sin comenzar', in_progress: 'En curso', completed: 'Completado' };

export default function GuidesProvider({ children }) {
  const { user, loading } = useUser();
  const router = useRouter();
  const tour = useGuidedTour(user, loading);
  const [center, setCenter] = useState(null);
  const [welcome, setWelcome] = useState(false);
  const dialog = useRef(null);
  const starting = useRef(false);

  useEffect(() => {
    const edited = event => {
      const field = event.target.closest?.('input,textarea,select');
      const form = field?.closest('form');
      if (form && !field.matches('[data-guide="search"]') && !form.closest('.tinku-guide-center')) form.dataset.guideDirty = 'true';
    };
    const reset = event => { if (event.target.matches?.('form')) delete event.target.dataset.guideDirty; };
    document.addEventListener('input', edited, true);
    document.addEventListener('change', edited, true);
    document.addEventListener('reset', reset, true);
    return () => {
      document.removeEventListener('input', edited, true);
      document.removeEventListener('change', edited, true);
      document.removeEventListener('reset', reset, true);
    };
  }, []);

  useEffect(() => {
    setCenter(null);
    setWelcome(false);
  }, [tour.scope]);

  useEffect(() => {
    if (!loading && guideScreen(router.pathname) === 'home') setWelcome(claimGuideWelcome(tour.scope));
    else setWelcome(false);
  }, [loading, router.pathname, tour.scope]);

  useEffect(() => {
    if (center !== null && !dialog.current?.open) dialog.current?.showModal();
    if (center === null && dialog.current?.open) dialog.current.close();
  }, [center]);

  async function start(guide, restart = false) {
    if (starting.current) return;
    starting.current = true;
    try {
    setWelcome(false);
    setCenter(null);
    // Let the native dialog release focus before Driver.js takes it.
    await new Promise(resolve => requestAnimationFrame(resolve));
    await tour.start(guide, restart);
    } finally { starting.current = false; }
  }

  const relevant = [...tour.guides].sort((a, b) => Number(stepsForGuide(b, tour.role).some(step => step.screen === center)) - Number(stepsForGuide(a, tour.role).some(step => step.screen === center)));
  return (
    <GuidesContext.Provider value={{ ...tour, openCenter: (screen = '') => { tour.pause(); setCenter(screen); } }}>
      {children}
      {!loading && (
        <aside className="tinku-guide-entry" aria-label="Recorridos de Tinku">
          {welcome && !tour.active ? (
            <div className="tinku-guide-welcome">
              <strong>Conoce Tinku a tu ritmo</strong>
              <p>Un recorrido breve para comenzar y guías por módulo para después.</p>
              <div className="tinku-guide-actions">
                <button type="button" onClick={() => void start(tour.guides.find(guide => guide.id === 'first-steps'))}>Comenzar</button>
                <button type="button" onClick={() => setWelcome(false)}>Ahora no</button>
              </div>
            </div>
          ) : <button type="button" className="tinku-guide-launch" onClick={() => setCenter(guideScreen(router.pathname) || '')}>Recorridos de Tinku</button>}
        </aside>
      )}
      {tour.notice && <div className="tinku-guide-notice" role="status">{tour.notice}<button type="button" onClick={() => tour.setNotice('')} aria-label="Cerrar aviso">×</button></div>}
      <dialog ref={dialog} className="tinku-guide-center" aria-labelledby="tinku-guides-title" onCancel={() => setCenter(null)} onClose={() => setCenter(null)}>
        <header className="tinku-guide-center-header">
          <div><h2 id="tinku-guides-title">Recorridos de Tinku</h2><p>Aprende por módulos y continúa cuando quieras.</p></div>
          <button type="button" aria-label="Cerrar recorridos" onClick={() => setCenter(null)}>×</button>
        </header>
        <p className="tinku-guide-note">Las guías explican las pantallas. No realizan compras, pagos, aprobaciones ni cambios en tus datos.</p>
        <div className="tinku-guide-catalog">
          {relevant.map(guide => {
            const progress = tour.progress[guide.id] || { status: 'not_started' };
            return <article key={guide.id} className="tinku-guide-card">
              <h3>{guide.title}</h3><p>{guide.summary}</p>
              <p className="tinku-guide-status">{statusLabels[progress.status]} · {stepsForGuide(guide, tour.role).length} pasos</p>
              <div className="tinku-guide-actions">
                <button type="button" onClick={() => void start(guide)}>{progress.status === 'in_progress' ? 'Continuar' : progress.status === 'completed' ? 'Repetir' : 'Comenzar'}</button>
                {progress.status === 'in_progress' && <button type="button" onClick={() => void start(guide, true)}>Desde el inicio</button>}
              </div>
            </article>;
          })}
        </div>
      </dialog>
    </GuidesContext.Provider>
  );
}

export function GuideHelpButton({ screen }) {
  const guides = useGuides();
  if (!guides) return null;
  return <button type="button" data-guide="guide-help" className="tinku-guide-context" onClick={() => guides.openCenter(screen)}>Ver guía</button>;
}
