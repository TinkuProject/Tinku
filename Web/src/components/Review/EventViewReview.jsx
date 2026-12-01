// File: src/components/Review/EventViewReview.jsx
'use client';

import { useMemo, useState } from 'react';
import {
    FaTimes,
    FaMapMarkerAlt,
    FaInfoCircle,
    FaCheckCircle,
    FaClock,
    FaBan,
    FaCalendarAlt,
    FaBuilding,
    FaLayerGroup,
    FaUsers,
} from 'react-icons/fa';

const UI = {
    primary: '#0077B6',
    border: '#E2E8F0',
    chipActive: '#DCFCE7',
    chipFinished: '#E0F2FE',
    chipPending: '#FEF3C7',
    chipRejected: '#FEE2E2',
};

const PLACEHOLDER = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="100%" height="100%" fill="#e2e8f0"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" fill="#64748b" font-family="Arial" font-size="42">Sin imagen</text></svg>')}`;

/* ===================== Utils ===================== */
function osmEmbedUrl(lat, lng, z = 14) {
    const bbox = [lng - 0.02, lat - 0.02, lng + 0.02, lat + 0.02].join('%2C');
    return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lng}&zoom=${z}`;
}

function mapEventStatus(raw) {
    const s = String(raw || '').toLowerCase();

    if (s === 'active') {
        return {
            key: 'active',
            label: 'Activo',
            bg: UI.chipActive,
            color: '#166534',
        };
    }

    if (s === 'finished') {
        return {
            key: 'finished',
            label: 'Finalizado',
            bg: UI.chipFinished,
            color: '#075985',
        };
    }

    if (s === 'cancelled') {
        return { key: 'cancelled', label: 'Cancelado', bg: UI.chipRejected, color: '#991B1B' };
    }

    // default: pending
    return {
        key: 'pending',
        label: 'Pendiente',
        bg: UI.chipPending,
        color: '#92400E',
    };
}

function mapValidated(raw) {
    const ok =
        raw === true ||
        raw === 1 ||
        (typeof raw === 'string' &&
            ['true', '1', 'yes', 'si', 'aprobado', 'validado'].includes(
                raw.toLowerCase()
            ));

    return ok;
}

/* ===================== Badges ===================== */
function StatusBadge({ status }) {
    const info = mapEventStatus(status);

    return (
        <span
            className="text-xs font-semibold px-2 py-1 rounded-full"
            style={{ background: info.bg, color: info.color }}
        >
            {info.label}
        </span>
    );
}

/* ===================== Componente ===================== */
export default function EventViewReview({
    event,
    images = [],
    categoryName = '—',
    onClose,
    onApprove,
    onReject,
    savingId,
}) {
    const gallery = images.length ? images : [PLACEHOLDER];
    const [current, setCurrent] = useState(0);
    const [reviewComment, setReviewComment] = useState('');

    // 👇 Nombre de negocio / empresa asociado
    const businessName =
        event?.business_name ||
        event?.business?.name ||
        event?.business?.business_name ||
        '—';
    const creatorName = [event?.creator?.first_name, event?.creator?.last_name]
        .filter(Boolean).join(' ').trim() || event?.creator?.username || event?.creator?.email || '—';

    const meta = useMemo(() => {
        const coords = event?.location?.coordinates;
        const lng = Number(event?.location?.longitude ?? coords?.[0] ?? event?.lng);
        const lat = Number(event?.location?.latitude ?? coords?.[1] ?? event?.lat);
        const hasLocation = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

        const statusInfo = mapEventStatus(
            event?.status ?? event?.event_status ?? 'pending'
        );

        const validated = mapValidated(
            event?.validated ??
            event?.is_validated ??
            event?.approved ??
            event?.validation ??
            event?.validation_status
        );

        const createdAt =
            event?.created_at || event?.createdAt || event?.created || null;

        return {
            lat,
            lng,
            statusKey: statusInfo.key,
            statusLabel: statusInfo.label,
            validated,
            createdAt,
            updatedAt: event?.updated_at || event?.updatedAt || null,
            hasLocation,
        };
    }, [event]);

    // ✅ Solo cuando el evento está en "pending" se pueden usar Aprobar/Rechazar
    const canEvaluate = meta.statusKey === 'pending';
    const isSaving =
        savingId != null &&
        Number(savingId) === Number(event?.id);

    const formatDate = (value) => value ? new Intl.DateTimeFormat('es-BO', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/La_Paz',
    }).format(new Date(value)) : '—';

    const approve = () => {
        if (window.confirm('¿Aprobar este evento?')) onApprove?.(reviewComment.trim());
    };
    const reject = () => {
        const message = reviewComment.trim();
        if (!message) return window.alert('Ingresa el motivo del rechazo.');
        onReject?.(message);
    };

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
                                {event?.name || 'Evento'}
                            </h2>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 mt-1">
                                {/* Categoría */}
                                <div className="inline-flex items-center gap-1">
                                    <FaLayerGroup className="text-[#0077B6]" />
                                    <span className="font-medium text-[#0077B6]">
                                        {categoryName}
                                    </span>
                                </div>

                                {/* Negocio / Empresa */}
                                <div className="inline-flex items-center gap-1 text-slate-700">
                                    <span className="mx-1 text-slate-400">·</span>
                                    <FaBuilding className="mr-1" />
                                    {businessName}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <StatusBadge status={event?.status} />

                            {/* ✅ Solo cuando el evento está pendiente */}
                            {canEvaluate && (
                                <>
                                    <button
                                        disabled={isSaving}
                                        onClick={() => {
                                            if (isSaving) return;
                                            approve();
                                        }}
                                        className={`inline-flex items-center gap-2 px-3 py-2 rounded-md text-white font-semibold transition
                ${isSaving
                                                ? 'bg-emerald-400 cursor-not-allowed opacity-70'
                                                : 'bg-emerald-600 hover:bg-emerald-700'
                                            }`}
                                        title="Aprobar"
                                    >
                                        <FaCheckCircle />
                                        {isSaving ? 'Procesando...' : 'Aprobar'}
                                    </button>

                                    <button
                                        disabled={isSaving}
                                        onClick={() => {
                                            if (isSaving) return;
                                            reject();
                                        }}
                                        className={`inline-flex items-center gap-2 px-3 py-2 rounded-md text-white font-semibold transition
                ${isSaving
                                                ? 'bg-rose-400 cursor-not-allowed opacity-70'
                                                : 'bg-rose-600 hover:bg-rose-700'
                                            }`}
                                        title="Rechazar"
                                    >
                                        <FaBan />
                                        {isSaving ? 'Procesando...' : 'Rechazar'}
                                    </button>
                                </>
                            )}

                            <button
                                onClick={onClose}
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
                            <div
                                className="rounded-lg overflow-hidden border"
                                style={{ borderColor: UI.border }}
                            >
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
                                                className={`relative aspect-[4/3] rounded-md overflow-hidden border ${i === current
                                                    ? 'ring-2 ring-[#0077B6]'
                                                    : 'hover:opacity-90'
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
                            <div
                                className="bg-white rounded-lg border p-4"
                                style={{ borderColor: UI.border }}
                            >
                                <div className="flex items-center gap-2 mb-3 text-slate-800">
                                    <FaInfoCircle />
                                    <h3 className="font-semibold">Detalle del evento</h3>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-[15px]">
                                    <Row
                                        label="Estado del evento"
                                        value={meta.statusLabel}
                                    />

                                    <Row
                                        label="Categoría"
                                        value={categoryName}
                                        icon={<FaLayerGroup className="text-slate-400" />}
                                    />

                                    <Row
                                        label="Negocio / Empresa"
                                        value={businessName}
                                        icon={<FaBuilding className="text-slate-400" />}
                                    />

                                    <Row
                                        label="Fecha de inicio"
                                        value={
                                            event?.start_date
                                                ? formatDate(event.start_date)
                                                : '—'
                                        }
                                        icon={<FaCalendarAlt className="text-slate-400" />}
                                    />

                                    <Row
                                        label="Fecha de fin"
                                        value={
                                            event?.end_date
                                                ? formatDate(event.end_date)
                                                : '—'
                                        }
                                        icon={<FaCalendarAlt className="text-slate-400" />}
                                    />

                                    <Row
                                        label="Nº esperado de asistentes"
                                        value={event?.capacity ?? 'Sin límite definido'}
                                        icon={<FaUsers className="text-slate-400" />}
                                    />

                                    <Row label="Asistentes registrados" value={event?.attendees_count ?? 0} icon={<FaUsers className="text-slate-400" />} />
                                    <Row label="Precio" value={`${event?.tinku_price ?? 0} Tinkus`} />
                                    <Row label="Organizador" value={creatorName} />

                                    <Row
                                        label="Dirección"
                                        value={event?.address || '—'}
                                        icon={<FaMapMarkerAlt className="text-[#0077B6]" />}
                                    />

                                    <Row
                                        label="Coordenadas"
                                        value={meta.hasLocation ? `${meta.lat.toFixed(5)}, ${meta.lng.toFixed(5)}` : 'Sin ubicación registrada'}
                                    />

                                    <Row
                                        label="Creado"
                                        value={
                                            meta.createdAt
                                                ? formatDate(meta.createdAt)
                                                : '—'
                                        }
                                        icon={<FaClock className="text-slate-400" />}
                                    />
                                    <Row label="Actualizado" value={formatDate(meta.updatedAt)} icon={<FaClock className="text-slate-400" />} />
                                </div>

                                {event?.description && (
                                    <div className="mt-4">
                                        <p className="text-sm font-medium text-slate-700 mb-1">
                                            Descripción
                                        </p>
                                        <p className="text-slate-700 whitespace-pre-line">
                                            {event.description}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {canEvaluate && (
                                <div className="bg-white rounded-lg border p-4" style={{ borderColor: UI.border }}>
                                    <label className="block text-sm font-semibold text-slate-800 mb-2">Comentario de revisión</label>
                                    <textarea value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} maxLength={500} rows={3} disabled={isSaving} className="w-full rounded-lg border border-slate-300 p-3 text-slate-900" placeholder="Opcional al aprobar. Obligatorio al rechazar." />
                                </div>
                            )}
                        </div>

                        {/* Derecha: mapa + Tinkus */}
                        <div className="space-y-4">
                            

                            {/* Mapa */}
                            {meta.hasLocation ? <div
                                className="bg-white rounded-lg border overflow-hidden"
                                style={{ borderColor: UI.border }}
                            >
                                <div
                                    className="px-4 py-2 text-sm font-semibold text-slate-700 border-b"
                                    style={{ borderColor: UI.border }}
                                >
                                    Ubicación del evento
                                </div>
                                <div className="h-56">
                                    <iframe
                                        title="mapa-evento"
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
                                    Este evento no tiene una ubicación válida registrada.
                                </div>
                            )}
                        </div>
                    </div>
                    {/* /content */}
                </div>
            </div>
        </div>
    );
}

function Row({ label, value, icon, render }) {
    const content = render ? render(value) : value;
    return (
        <div className="grid grid-cols-[160px_1fr] items-start gap-3">
            <div className="text-slate-500 font-medium flex items-center gap-2">
                {icon} {label}
            </div>
            <div className="text-slate-800">{content ?? '—'}</div>
        </div>
    );
}
