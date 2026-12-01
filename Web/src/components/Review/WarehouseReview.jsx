'use client';

import { useEffect, useMemo, useState } from 'react';
import { FaCheck, FaEye, FaSearch, FaSyncAlt, FaTimes, FaWarehouse } from 'react-icons/fa';
import toast from 'react-hot-toast';
import useWarehouses from '@/hooks/useWarehouses';

const PAGE_SIZE = 8;
const FILTERS = [
  { id: 'pending', label: 'Pendientes' },
  { id: 'active', label: 'Activos' },
  { id: 'rejected', label: 'Rechazados' },
  { id: 'all', label: 'Todos' },
];
const LABELS = { pending: 'Pendiente', active: 'Activo', inactive: 'Rechazado', archived: 'Archivado' };
const STYLES = {
  pending: 'bg-amber-100 text-amber-800',
  active: 'bg-emerald-100 text-emerald-800',
  inactive: 'bg-rose-100 text-rose-800',
  archived: 'bg-slate-100 text-slate-700',
};

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('es-BO', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function Field({ label, children, wide = false }) {
  return (
    <div className={wide ? 'md:col-span-2' : ''}>
      <dt className="text-slate-500">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap font-medium text-slate-900">{children || '—'}</dd>
    </div>
  );
}

function WarehouseDetail({ warehouse, saving, onClose, onApprove, onReject }) {
  const [action, setAction] = useState(null);
  const [reason, setReason] = useState('');
  const status = String(warehouse.status || 'pending').toLowerCase();
  const pending = status === 'pending';
  const owner = [warehouse.owner_first_name, warehouse.owner_last_name]
    .filter(Boolean).join(' ') || warehouse.owner_username || '—';
  const location = warehouse.location;

  const confirmReject = () => {
    const message = reason.trim();
    if (!message) return toast.error('El motivo de rechazo es obligatorio.');
    onReject(message);
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b bg-white px-6 py-5">
          <div>
            <h3 className="text-2xl font-bold text-slate-900">{warehouse.name}</h3>
            <p className="text-sm text-slate-500">Detalle del almacén</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-sm font-bold ${STYLES[status] || STYLES.archived}`}>
              {LABELS[status] || 'Desconocido'}
            </span>
            <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar" className="rounded-full border p-3 text-slate-600 disabled:opacity-50">
              <FaTimes />
            </button>
          </div>
        </header>

        <div className="space-y-5 p-6">
          <section className="rounded-xl border border-slate-200 p-5">
            <h4 className="mb-4 text-lg font-bold text-slate-900">Información del almacén</h4>
            <dl className="grid gap-4 text-sm md:grid-cols-2">
              <Field label="Propietario">{owner}</Field>
              <Field label="Correo del propietario">{warehouse.owner_email}</Field>
              <Field label="Correo del almacén">{warehouse.email}</Field>
              <Field label="Teléfono">{warehouse.phone}</Field>
              <Field label="Dirección" wide>{warehouse.address || 'Sin dirección registrada'}</Field>
              <Field label="Coordenadas">
                {location ? `${Number(location.latitude).toFixed(5)}, ${Number(location.longitude).toFixed(5)}` : '—'}
              </Field>
              <Field label="Validación">{warehouse.validated ? 'Validado' : 'No validado'}</Field>
              <Field label="Creado">{formatDate(warehouse.created_at)}</Field>
              <Field label="Actualizado">{formatDate(warehouse.updated_at)}</Field>
              <Field label="Descripción" wide>{warehouse.description}</Field>
              {warehouse.review_comment && (
                <Field label="Motivo de la revisión" wide>
                  <span className="block rounded-lg bg-rose-50 p-3 text-rose-800">{warehouse.review_comment}</span>
                </Field>
              )}
            </dl>
          </section>

          {pending && action === 'approve' && (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="font-semibold text-emerald-900">¿Confirmas que revisaste los datos y deseas aprobar este almacén?</p>
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => setAction(null)} disabled={saving} className="rounded-lg border bg-white px-4 py-2">Cancelar</button>
                <button type="button" onClick={onApprove} disabled={saving} className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white disabled:opacity-60">
                  {saving ? 'Procesando…' : 'Confirmar aprobación'}
                </button>
              </div>
            </section>
          )}

          {pending && action === 'reject' && (
            <section className="rounded-xl border border-rose-200 bg-rose-50 p-4">
              <label htmlFor="warehouse-rejection" className="font-semibold text-rose-900">Motivo del rechazo</label>
              <textarea id="warehouse-rejection" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={4} className="mt-2 w-full rounded-lg border border-rose-200 bg-white p-3 outline-none" placeholder="Explica qué debe corregir el socio…" />
              <p className="mt-1 text-right text-xs text-slate-500">{reason.length}/500</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setAction(null)} disabled={saving} className="rounded-lg border bg-white px-4 py-2">Cancelar</button>
                <button type="button" onClick={confirmReject} disabled={saving || !reason.trim()} className="rounded-lg bg-rose-600 px-4 py-2 font-semibold text-white disabled:opacity-60">
                  {saving ? 'Procesando…' : 'Confirmar rechazo'}
                </button>
              </div>
            </section>
          )}
        </div>

        {pending && !action && (
          <footer className="sticky bottom-0 flex justify-end gap-3 border-t bg-white px-6 py-4">
            <button type="button" onClick={() => setAction('reject')} className="rounded-lg border border-rose-200 px-4 py-2 font-semibold text-rose-700"><FaTimes className="mr-2 inline" />Rechazar</button>
            <button type="button" onClick={() => setAction('approve')} className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white"><FaCheck className="mr-2 inline" />Aprobar</button>
          </footer>
        )}
      </div>
    </div>
  );
}

export default function WarehouseReview() {
  const {
    warehouses, status, setStatus, loading, savingId, error,
    canReview, fetchAll, approveOne, rejectOne,
  } = useWarehouses();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState(null);

  const visibleRows = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return warehouses;
    return warehouses.filter((warehouse) =>
      [warehouse.name, warehouse.description, warehouse.address, warehouse.email,
        warehouse.phone, warehouse.owner_email, warehouse.owner_username]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalized))
    );
  }, [warehouses, query]);
  const totalPages = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE));
  const pageRows = visibleRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [query, status]);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const approve = async () => {
    const updated = await approveOne(viewing.id);
    if (!updated) return toast.error('No se pudo aprobar el almacén.');
    toast.success('Almacén aprobado.');
    setViewing(null);
    await fetchAll(status);
  };

  const reject = async (message) => {
    const updated = await rejectOne(viewing.id, message);
    if (!updated) return toast.error('No se pudo rechazar el almacén.');
    toast.success('Almacén rechazado.');
    setViewing(null);
    await fetchAll(status);
  };

  if (!canReview) {
    return <p className="rounded-lg border bg-white p-5 text-slate-600">No tienes permiso para revisar almacenes.</p>;
  }

  return (
    <section>
      <h2 className="text-2xl font-semibold text-slate-900">Revisión de almacenes</h2>
      <p className="mb-4 text-slate-600">Revisa la información y aprueba o rechaza almacenes registrados por socios.</p>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => (
          <button key={filter.id} type="button" onClick={() => setStatus(filter.id)} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${status === filter.id ? 'border-[#0077B6] bg-white text-[#0077B6]' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
            {filter.label}
          </button>
        ))}
        <button type="button" onClick={() => fetchAll(status)} disabled={loading} className="ml-auto inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700">
          <FaSyncAlt className={loading ? 'animate-spin' : ''} /> Recargar
        </button>
      </div>

      <label className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <FaSearch className="text-slate-400" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por almacén, propietario, dirección, correo o teléfono" className="w-full bg-transparent text-slate-900 outline-none placeholder:text-slate-400" />
      </label>

      {error && <p className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-700">{error}</p>}
      {loading && !warehouses.length ? (
        <p className="rounded-lg border bg-white p-6 text-center text-slate-500">Cargando almacenes…</p>
      ) : pageRows.length ? (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {pageRows.map((warehouse) => {
              const currentStatus = String(warehouse.status || 'pending').toLowerCase();
              return (
                <article key={warehouse.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex gap-3"><FaWarehouse className="mt-1 text-xl text-[#0077B6]" /><div><h3 className="font-bold text-slate-900">{warehouse.name}</h3><p className="mt-1 text-sm text-slate-600">{warehouse.address || 'Sin dirección registrada'}</p></div></div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${STYLES[currentStatus] || STYLES.archived}`}>{LABELS[currentStatus] || 'Desconocido'}</span>
                  </div>
                  {warehouse.description && <p className="mt-4 line-clamp-2 text-sm text-slate-600">{warehouse.description}</p>}
                  <div className="mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-2"><span>{warehouse.email || 'Sin correo'}</span><span>{warehouse.phone || 'Sin teléfono'}</span></div>
                  <button type="button" onClick={() => setViewing(warehouse)} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0077B6] px-3 py-2 font-semibold text-white"><FaEye /> Ver detalle</button>
                </article>
              );
            })}
          </div>
          {totalPages > 1 && (
            <div className="mt-5 flex items-center justify-end gap-3">
              <button type="button" disabled={page === 1} onClick={() => setPage((current) => current - 1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Anterior</button>
              <span className="text-sm text-slate-600">Página {page} de {totalPages}</span>
              <button type="button" disabled={page === totalPages} onClick={() => setPage((current) => current + 1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Siguiente</button>
            </div>
          )}
        </>
      ) : (
        <p className="rounded-lg border bg-white p-6 text-center text-slate-500">No hay almacenes para este filtro.</p>
      )}

      {viewing && (
        <WarehouseDetail warehouse={viewing} saving={savingId === viewing.id} onClose={() => !savingId && setViewing(null)} onApprove={approve} onReject={reject} />
      )}
    </section>
  );
}
