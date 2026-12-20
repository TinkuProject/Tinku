import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/services/apiClient';

export default function ReviewModeration() {
  const [rows, setRows] = useState([]);
  const offset = useRef(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const load = useCallback(async (append = false) => {
    setLoading(true);
    try {
      const response = await apiFetch(`/reviews/moderation?limit=50&offset=${append ? offset.current : 0}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudieron cargar las reseñas');
      offset.current = append ? offset.current + data.length : data.length;
      setRows(previous => append ? [...previous, ...data] : data); setHasMore(data.length === 50); setError('');
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function resolve(status) {
    setSaving(true);
    try {
      const response = await apiFetch(`/reviews/${selected.id}/moderation`, {
        method: 'PATCH', body: JSON.stringify({ status, reason: reason.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo resolver');
      setSelected(null); setReason(''); await load();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }
  return <section className="space-y-4 text-slate-900">
    <h2 className="text-xl font-semibold">Moderación de reseñas</h2>
    <p>Revisa denuncias y reseñas ocultas. La decisión actualiza su valoración pública y queda auditada.</p>
    <button onClick={() => load()} disabled={loading || saving} className="rounded border px-4 py-2">Actualizar</button>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {loading ? <p>Cargando…</p> : rows.length === 0 ? <p>No hay reseñas pendientes u ocultas.</p> : rows.map(row =>
      <article key={row.id} className="space-y-2 rounded-xl border bg-white p-4">
        <p className="font-semibold">{row.entity_type} #{row.entity_id} · {row.rating} estrellas · {row.status}</p>
        <p>{row.comment || 'Sin comentario'}</p>
        {(row.reports || []).map(report => <p key={report.id} className="rounded bg-amber-50 p-2">Denuncia: {report.reason}</p>)}
        <button onClick={() => { setSelected(row); setReason(''); }} disabled={saving} className="rounded bg-sky-700 px-4 py-2 text-white">Revisar</button>
      </article>)}
    {hasMore && !loading && <button onClick={() => load(true)} disabled={saving} className="rounded border px-4 py-2">Cargar m?s</button>}
    {selected && <div role="dialog" aria-modal="true" aria-label="Resolver reseña" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg space-y-4 rounded-xl bg-white p-6">
        <h3 className="text-lg font-semibold">Resolver reseña #{selected.id}</h3>
        <label className="block">Motivo de la decisión
          <textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={500} rows={4} className="mt-2 w-full rounded border p-2" />
        </label>
        <div className="flex flex-wrap gap-3">
          <button disabled={saving} onClick={() => setSelected(null)} className="rounded border px-4 py-2">Cancelar</button>
          <button disabled={saving || reason.trim().length < 10} onClick={() => resolve('visible')} className="rounded bg-emerald-700 px-4 py-2 text-white">Publicar / restaurar</button>
          <button disabled={saving || reason.trim().length < 10} onClick={() => resolve('hidden')} className="rounded bg-red-700 px-4 py-2 text-white">Ocultar</button>
        </div>
      </div>
    </div>}
  </section>;
}
