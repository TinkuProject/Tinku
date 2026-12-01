// File: src/components/Review/BusinessViewReview.jsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  FaTimes,
  FaGlobe,
  FaPhone,
  FaEnvelope,
  FaMapMarkerAlt,
  FaExternalLinkAlt,
  FaUser,
  FaInfoCircle,
  FaCheckCircle,
  FaClock,
  FaBan,
} from 'react-icons/fa';

const UI = {
  primary: '#0077B6',
  border: '#E2E8F0',
  chipActive: '#DCFCE7',
  chipPaused: '#FFE4E6',
  chipPending: '#FEF3C7',
  chipRejected: '#FEE2E2',
};

const PLACEHOLDER = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="100%" height="100%" fill="#e2e8f0"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" fill="#64748b" font-family="Arial" font-size="42">Sin imagen</text></svg>'
)}`;


/* ===================== Utils ===================== */
function ensureHttp(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

function osmEmbedUrl(lat, lng, z = 14) {
  const bbox = [lng - 0.02, lat - 0.02, lng + 0.02, lat + 0.02].join('%2C');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lng}&zoom=${z}`;
}

function displayNameFrom(u) {
  if (!u) return '';
  const username = u.username || u.user_name || '';
  const full =
    [u.first_name, u.last_name].filter(Boolean).join(' ').trim() ||
    [u.firstname, u.lastname].filter(Boolean).join(' ').trim() ||
    u.full_name ||
    u.displayName ||
    u.name ||
    '';
  return (username || full || u.email || '').toString().trim();
}

function StatusBadge({ status }) {
  const s = String(status || '')
    .trim()
    .toLowerCase();

  if (s === 'active') {
    return (
      <span
        className="text-xs font-semibold px-2 py-1 rounded-full"
        style={{
          background: UI.chipActive,
          color: '#166534',
        }}
      >
        Activo
      </span>
    );
  }

  if (s === 'suspended') {
    return (
      <span
        className="text-xs font-semibold px-2 py-1 rounded-full"
        style={{
          background: UI.chipRejected,
          color: '#991B1B',
        }}
      >
        Rechazado
      </span>
    );
  }

  if (s === 'inactive') {
    return (
      <span className="text-xs font-semibold px-2 py-1 rounded-full bg-slate-200 text-slate-700">
        Inactivo
      </span>
    );
  }

  return (
    <span
      className="text-xs font-semibold px-2 py-1 rounded-full"
      style={{
        background: UI.chipPending,
        color: '#92400E',
      }}
    >
      Pendiente
    </span>
  );
}

/* ===================== Componente ===================== */
export default function BusinessViewReview({
  business,
  images = [],
  categoryName = '—',
  onClose,
  onApprove,
  onReject,
  isSubmitting = false,
}) {
  const gallery = images.length ? images : [PLACEHOLDER];
  const [current, setCurrent] = useState(0);
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    setCurrent(0);
    setRejecting(false);
    setRejectionReason('');
  }, [business?.id]);

  const meta = useMemo(() => {
    const coords = business?.location?.coordinates;
    const lng = Number(
      business?.location?.longitude ?? coords?.[0] ?? business?.lng
    );
    const lat = Number(
      business?.location?.latitude ?? coords?.[1] ?? business?.lat
    );
    const hasLocation = Number.isFinite(lat) && Number.isFinite(lng) &&
      lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

    const status = String(
      business?.status ??
      business?.estado ??
      'pending'
    )
      .trim()
      .toLowerCase();

    const statusLabel =
      status === 'active'
        ? 'Activo'
        : status === 'suspended'
          ? 'Rechazado'
          : status === 'inactive'
            ? 'Inactivo'
            : 'Pendiente';

    return {
      lat,
      lng,
      status,
      statusLabel,
      hasLocation,
    };
  }, [business]);



  const createdAt =
    business?.created_at || business?.createdAt || business?.created || '';
  const updatedAt = business?.updated_at || business?.updatedAt || '';
  const ownerName = displayNameFrom(business?.owner) || '—';
  const ownerEmail = business?.owner?.email || '—';
  const businessType = business?.business_type === 'service'
    ? 'Servicio'
    : business?.business_type === 'business'
      ? 'Negocio'
      : '—';
  const formatDate = (value) => value
    ? new Intl.DateTimeFormat('es-BO', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'America/La_Paz',
    }).format(new Date(value))
    : '—';

  const canEvaluate = meta.status === 'pending';

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-0 grid place-items-center p-6">
        <div
          className="w-full max-w-6xl bg-white rounded-xl shadow-2xl border overflow-hidden"
          style={{ borderColor: UI.border }}
        >
          {/* Header */}
          <div
            className="px-6 py-4 flex items-center justify-between"
            style={{ borderBottom: `1px solid ${UI.border}`, background: '#F8FAFC' }}
          >
            <div className="min-w-0">
              <h2 className="text-2xl font-bold text-slate-900 truncate">
                {business?.name || 'Negocio'}
              </h2>
              <p className="text-sm text-[#0077B6] font-medium">
                {categoryName} · {businessType}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <StatusBadge status={meta.status} />

              {canEvaluate && (
                <>
                  <button
                    onClick={() => {
                      if (window.confirm('¿Aprobar este negocio?')) onApprove?.(business);
                    }}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-white font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
                    title="Aprobar"
                  >
                    <FaCheckCircle /> Aprobar
                  </button>

                  <button
                    onClick={() => setRejecting(true)}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-white font-semibold bg-rose-600 hover:bg-rose-700 disabled:opacity-60"
                    title="Rechazar"
                  >
                    <FaBan /> Rechazar
                  </button>
                </>
              )}

              <button
                onClick={onClose}
                disabled={isSubmitting}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full border text-slate-700 hover:bg-slate-50"
                title="Cerrar"
                aria-label="Cerrar"
              >
                <FaTimes />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 max-h-[75vh] overflow-y-auto">
            {/* Izquierda: galería + detalle */}
            <div className="lg:col-span-2 space-y-4">
              {/* Galería */}
              <div className="rounded-lg overflow-hidden border" style={{ borderColor: UI.border }}>
                <img
                  src={gallery[current] || PLACEHOLDER}
                  alt={`img-${current}`}
                  className="w-full h-72 object-cover bg-slate-100"
                  onError={(e) => (e.currentTarget.src = PLACEHOLDER)}
                />
                {gallery.length > 1 && (
                  <div className="p-3 grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 gap-2 bg-white">
                    {gallery.map((url, i) => (
                      <button
                        key={`${url}-${i}`}
                        className={`relative aspect-[4/3] rounded-md overflow-hidden border ${i === current ? 'ring-2 ring-[#0077B6]' : 'hover:opacity-90'
                          }`}
                        style={{ borderColor: UI.border }}
                        onClick={() => setCurrent(i)}
                        aria-label={`Ver imagen ${i + 1}`}
                      >
                        <img
                          src={url}
                          alt={`thumb-${i}`}
                          className="w-full h-full object-cover"
                          onError={(e) => (e.currentTarget.src = PLACEHOLDER)}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Detalle */}
              <div className="bg-white rounded-lg border p-4" style={{ borderColor: UI.border }}>
                <div className="flex items-center gap-2 mb-3 text-slate-800">
                  <FaInfoCircle />
                  <h3 className="font-semibold">Detalle</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-[15px]">
                  <Row label="Estado" value={meta.statusLabel} />
                  <Row
                    label="Tipo de negocio"
                    value={businessType}
                  />
                  <Row label="Categoría" value={categoryName} />
                  <Row label="NIT" value={business?.nit || '—'} />
                  <Row
                    label="Email"
                    value={business?.email || '—'}
                    render={(v) =>
                      v && v !== '—' ? (
                        <a
                          href={`mailto:${v}`}
                          className="inline-flex items-center gap-2 text-slate-700 hover:underline"
                        >
                          <FaEnvelope /> {v}
                        </a>
                      ) : (
                        '—'
                      )
                    }
                  />
                  <Row
                    label="Teléfono"
                    value={business?.phone || '—'}
                    render={(v) =>
                      v && v !== '—' ? (
                        <a
                          href={`tel:${v}`}
                          className="inline-flex items-center gap-2 text-slate-700 hover:underline"
                        >
                          <FaPhone /> {v}
                        </a>
                      ) : (
                        '—'
                      )
                    }
                  />
                  <Row
                    label="Website"
                    value={business?.website || '—'}
                    render={(v) =>
                      v && v !== '—' ? (
                        <a
                          href={ensureHttp(v)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 text-[#0077B6] hover:underline"
                        >
                          <FaGlobe /> {v} <FaExternalLinkAlt className="opacity-70" />
                        </a>
                      ) : (
                        '—'
                      )
                    }
                  />
                  <Row
                    label="Dirección"
                    value={business?.address || '—'}
                    icon={<FaMapMarkerAlt className="text-[#0077B6]" />}
                  />
                  <Row
                    label="Coordenadas"
                    value={meta.hasLocation
                      ? `${meta.lat.toFixed(5)}, ${meta.lng.toFixed(5)}`
                      : 'Sin ubicación registrada'}
                  />
                  <Row
                    label="Creado"
                    value={formatDate(createdAt)}
                    icon={<FaClock className="text-slate-400" />}
                  />
                  <Row label="Actualizado" value={formatDate(updatedAt)} icon={<FaClock className="text-slate-400" />} />
                  <Row label="Validación" value={business?.validated ? 'Validado' : 'No validado'} />
                  <Row label="Propietario" value={ownerName} icon={<FaUser className="text-slate-400" />} />
                  <Row label="Correo propietario" value={ownerEmail} icon={<FaEnvelope className="text-slate-400" />} />
                </div>

                <div className="mt-4">
                  <p className="text-sm font-medium text-slate-700 mb-1">
                    Descripción
                  </p>
                  <p className="text-slate-700 whitespace-pre-line">
                    {business?.description || '—'}
                  </p>
                </div>
              </div>
            </div>

            {/* Derecha: Tinkus + mapa */}
            <div className="space-y-4">
            
              {/* Card de mapa */}
              {meta.hasLocation ? <div
                className="bg-white rounded-lg border overflow-hidden"
                style={{ borderColor: UI.border }}
              >
                <div
                  className="px-4 py-2 text-sm font-semibold text-slate-700 border-b"
                  style={{ borderColor: UI.border }}
                >
                  Ubicación
                </div>
                <div className="h-56">
                  <iframe
                    title="mapa"
                    className="w-full h-full"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    src={osmEmbedUrl(meta.lat, meta.lng)}
                  />
                </div>
                <div className="px-4 py-3 text-xs text-slate-600">
                  Lat: <b>{meta.lat.toFixed(5)}</b> · Lng:{' '}
                  <b>{meta.lng.toFixed(5)}</b>
                </div>
              </div> : (
                <div className="bg-white rounded-lg border p-4 text-sm text-slate-600" style={{ borderColor: UI.border }}>
                  Este negocio no tiene una ubicación válida registrada.
                </div>
              )}
            </div>
          </div>
          {/* /content */}
          {rejecting && (
            <div className="border-t p-4 bg-rose-50" style={{ borderColor: UI.border }}>
              <label className="block text-sm font-semibold text-slate-800 mb-2">
                Motivo del rechazo
              </label>
              <textarea
                value={rejectionReason}
                onChange={(event) => setRejectionReason(event.target.value)}
                maxLength={500}
                rows={3}
                className="w-full rounded-lg border border-slate-300 p-3 text-slate-900"
                placeholder="Explica por qué se rechaza el negocio…"
                disabled={isSubmitting}
              />
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setRejecting(false)} disabled={isSubmitting} className="px-4 py-2 rounded-lg border bg-white disabled:opacity-60">
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || !rejectionReason.trim()}
                  onClick={() => onReject?.(rejectionReason.trim())}
                  className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-50"
                >
                  {isSubmitting ? 'Procesando…' : 'Confirmar rechazo'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, icon, render }) {
  const content = render ? render(value) : value;
  return (
    <div className="grid grid-cols-[140px_1fr] items-start gap-3">
      <div className="text-slate-500 font-medium flex items-center gap-2">
        {icon} {label}
      </div>
      <div className="text-slate-800">{content ?? '—'}</div>
    </div>
  );
}
