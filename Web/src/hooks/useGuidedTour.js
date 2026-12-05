import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { availableGuides, escapeGuideText, findGuideTarget, guideRoute, hasOpenGuideForm, stepsForGuide } from '@/config/guides';
import { guideScope, loadGuideProgress, saveGuideProgress } from '@/services/guideProgressService';

export default function useGuidedTour(user, loading) {
  const router = useRouter();
  const role = user?.role || user?.profile?.role || 'guest';
  const scope = guideScope(user);
  const [progress, setProgress] = useState({});
  const [active, setActive] = useState(null);
  const [notice, setNotice] = useState('');
  const session = useRef(null), engine = useRef(null), generation = useRef(0), alive = useRef(true);
  const identity = useRef(scope), routerRef = useRef(router);
  identity.current = scope;
  routerRef.current = router;

  const persist = useCallback((current, status) => {
    const value = { status, stepId: current.steps[current.index].id };
    saveGuideProgress(current.scope, current.guide, value);
    if (alive.current && identity.current === current.scope) setProgress(previous => ({ ...previous, [current.guide.id]: value }));
  }, []);

  const destroy = useCallback(() => {
    const previous = engine.current;
    engine.current = null;
    if (previous) { previous.internal = true; previous.driver.destroy(); }
  }, []);

  const pause = useCallback(() => {
    generation.current++;
    if (session.current) persist(session.current, 'in_progress');
    session.current = null;
    destroy();
    if (alive.current) setActive(null);
  }, [destroy, persist]);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; destroy(); };
  }, [destroy]);

  useEffect(() => {
    pause();
    setNotice('');
    if (!loading) setProgress(Object.fromEntries(availableGuides(role).map(guide => [guide.id, loadGuideProgress(scope, guide)])));
  }, [scope, role, loading, pause]);

  useEffect(() => {
    const onRoute = () => { if (session.current && !session.current.navigating) pause(); };
    router.events.on('routeChangeStart', onRoute);
    const onPageHide = () => pause();
    window.addEventListener('pagehide', onPageHide);
    return () => { router.events.off('routeChangeStart', onRoute); window.removeEventListener('pagehide', onPageHide); };
  }, [router.events, pause]);

  const show = useCallback(async function showStep(current, index) {
    if (!current || identity.current !== current.scope) return;
    if (current.moving) return;
    current.moving = true;
    const token = ++generation.current;
    destroy();
    if (index >= current.steps.length) {
      persist(current, 'completed');
      session.current = null;
      setActive(null);
      setNotice('Recorrido completado. Puedes repetirlo desde Recorridos de Tinku.');
      return;
    }
    current.index = Math.max(0, index);
    const step = current.steps[current.index];
    persist(current, 'in_progress');
    setActive({ guideId: current.guide.id, index: current.index });
    try {
      const route = guideRoute(step.screen, current.role);
      if (!route) throw Error('Unavailable screen');
      current.navigating = true;
      if (routerRef.current.pathname !== route) await routerRef.current.push(route);
      current.navigating = false;
      let target;
      for (let attempt = 0; attempt < 40; attempt++) {
        if (!alive.current || token !== generation.current || identity.current !== current.scope) return;
        target = findGuideTarget(step);
        if (target) break;
        await new Promise(resolve => setTimeout(resolve, 120));
      }
      const missing = !target;
      target ||= findGuideTarget({ ...step, target: 'header' });
      if (!target) throw Error('Missing guide target');
      const { driver } = await import('driver.js');
      if (!alive.current || token !== generation.current || identity.current !== current.scope) return;
      const record = { internal: false, driver: null };
      const next = () => { current.moving = false; void showStep(current, current.index + 1); };
      const previous = () => { current.moving = false; void showStep(current, current.index - 1); };
      record.driver = driver({
        animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        overlayColor: '#102b46', overlayOpacity: .65, stageRadius: 12,
        allowClose: true, overlayClickBehavior: 'none',
        disableActiveInteraction: !step.interactive || missing,
        showProgress: true, progressText: `Paso ${current.index + 1} de ${current.steps.length}`,
        doneBtnText: current.index === current.steps.length - 1 ? 'Finalizar' : 'Siguiente',
        nextBtnText: 'Siguiente', prevBtnText: 'Anterior', closeBtnLabel: 'Salir y continuar después',
        popoverClass: 'tinku-guide-popover',
        onNextClick: next, onDoneClick: next, onPrevClick: previous,
        onDestroyed: () => { if (!record.internal && session.current === current) pause(); },
        steps: [{
          element: target,
          advanceOn: step.interactive && !missing ? { event: 'keydown', when: (_element, _step, options) => options.event.key === 'Enter' } : false,
          popover: {
            title: escapeGuideText(step.title),
            description: escapeGuideText(step.body) + (missing ? '<p>Esta opción aparece cuando hay datos y permisos disponibles. Puedes continuar con la explicación.</p>' : ''),
            showButtons: current.index ? ['previous', 'next', 'close'] : ['next', 'close'],
          },
        }],
      });
      engine.current = record;
      current.moving = false;
      record.driver.drive();
    } catch {
      if (token === generation.current && alive.current) {
        pause();
        setNotice('Recorrido pausado: la sección aún no está disponible. Puedes continuarlo desde el centro de recorridos.');
      }
    } finally { current.moving = false; current.navigating = false; }
  }, [destroy, persist, pause]);

  const start = useCallback(async (guide, restart = false) => {
    if (loading || identity.current !== scope || !guide?.platforms.web?.roles.includes(role)) return;
    pause();
    setNotice('');
    const steps = stepsForGuide(guide, role);
    if (!steps.length) return;
    if (steps.some(step => guideRoute(step.screen, role) !== routerRef.current.pathname) && hasOpenGuideForm()) {
      setNotice('Guarda o cierra el formulario abierto antes de iniciar un recorrido que cambie de sección.');
      return;
    }
    const saved = loadGuideProgress(scope, guide);
    const savedIndex = restart || saved.status === 'completed' ? 0 : steps.findIndex(step => step.id === saved.stepId);
    const current = { guide, role, scope, steps, index: Math.max(0, savedIndex), navigating: false, moving: false };
    session.current = current;
    await show(current, current.index);
  }, [loading, role, scope, pause, show]);

  return { guides: availableGuides(role), progress, active, notice, setNotice, start, pause, scope, role };
}
