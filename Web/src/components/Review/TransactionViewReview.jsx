'use client';

import { useEffect, useState } from 'react';
import { commercialTermsFromJson, financeStatusLabel as getStatusLabel } from '@/generated/finance-contract';
import {
    FaTimes,
    FaMoneyBillWave,
    FaUser,
    FaTag,
    FaCommentDots,
    FaEnvelope,
    FaPhone,
    FaImage,
} from 'react-icons/fa';

const UI = {
    primary: '#0077B6',
    border: '#E2E8F0',
    soft: '#F8FAFC',
};

function getTypeLabel(type) {
    return {
        subscription: 'Suscripción',
        coin_purchase: 'Compra de Tinkus',
        partner_upgrade: 'Registro como socio',
        marketplace_order: 'Compra en Marketplace',
    }[type] || type || '—';
}

export default function TransactionViewReview({
    tx,
    user,          // usuario enriquecido
    isOpen,
    onClose,
    onApprove,
    onReject,
    savingId,
    proofUrl,
}) {
    const [showProof, setShowProof] = useState(false);
    const [bankCode, setBankCode] = useState('');
    const [bankReference, setBankReference] = useState('');
    const [action, setAction] = useState(null);
    const [rejectionReason, setRejectionReason] = useState('');

    useEffect(() => {
        setAction(null);
        setBankCode('');
        setBankReference('');
        setRejectionReason('');
        setShowProof(false);
    }, [isOpen, tx?.id]);

    if (!isOpen || !tx) return null;

    const requestStatus = String(tx.status || '').toLowerCase();
    const paymentStatus = String(tx.payment?.status || 'unknown').toLowerCase();

    const isPending =
        requestStatus === 'pending' &&
        paymentStatus === 'pending';
    const isSaving = savingId === tx.id;

    const terms = commercialTermsFromJson(tx.payment?.commercial_snapshot);
    const currency =
        tx.payment?.currency ||
        tx.currency ||
        'BOB';
    const isBOB = String(currency).toUpperCase() === 'BOB';
    const amount = Number(tx.payment?.amount ?? tx.amount ?? 0);
    const formattedAmount = new Intl.NumberFormat('es-BO', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(Number.isFinite(amount) ? amount : 0);
    const paymentStatusClass = paymentStatus === 'approved'
        ? 'text-green-600'
        : paymentStatus === 'rejected' || paymentStatus === 'failed'
            ? 'text-red-600'
            : paymentStatus === 'pending' ? 'text-amber-600' : 'text-gray-600';
    const userIsActive = ['active', '1', 'true'].includes(
        String(user?.status ?? '').toLowerCase()
    );

    const dateStr =
        tx.transaction_date ??
        tx.transactionDate ??
        tx.created_at ??
        tx.createdAt ??
        null;

    const updatedStr = tx.updated_at ?? tx.updatedAt ?? null;

    const formattedDate = dateStr
        ? new Date(dateStr).toLocaleString('es-BO', {
            dateStyle: 'short',
            timeStyle: 'short',
        })
        : 'Sin fecha';

    const formattedUpdated = updatedStr
        ? new Date(updatedStr).toLocaleString('es-BO', {
            dateStyle: 'short',
            timeStyle: 'short',
        })
        : '—';

    // Datos amigables del usuario (si existen)
    const displayName = user
        ? (
            user.username ||
            `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() ||
            user.email ||
            'Usuario'
        ).trim()
        : null;

    const initials = displayName
        ? (() => {
            const parts = displayName.split(' ').filter(Boolean);
            const first = parts[0]?.[0] ?? '';
            const second = parts[1]?.[0] ?? '';
            return (first + second).toUpperCase() || 'U';
        })()
        : 'U';

    const email = user?.email ?? null;
    const phone = user?.phone ?? null;
    const username = user?.username ?? null;
    const fullName = user
        ? `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || displayName
        : null;

    const coinBalance =
        typeof user?.coin_balance === 'number'
            ? user.coin_balance
            : user?.coin_balance != null
                ? Number(user.coin_balance)
                : null;

    return (
        <>
            {/* MODAL PRINCIPAL */}
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
                <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
                    {/* Header */}
                    <div
                        className="flex items-center justify-between px-5 py-3 border-b"
                        style={{ borderColor: UI.border }}
                    >
                        <div>
                            <h2 className="text-lg font-semibold text-gray-800">
                                Solicitud de pago #{tx.id ?? '—'}
                            </h2>
                            <p className="text-xs text-gray-500">
                                Estado:{' '}
                                <span className="font-medium">
                                    {getStatusLabel(tx.status)}
                                </span>
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1 rounded-full hover:bg-gray-100 text-black"
                        >
                            <FaTimes />
                        </button>
                    </div>

                    {/* Body */}
                    <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 bg-slate-50/60">
                        {/* Detalle del pago */}
                        <section
                            className="bg-white rounded-xl border p-4 space-y-2"
                            style={{ borderColor: UI.border }}
                        >
                            <div className="flex items-center gap-2 text-gray-700">
                                <FaMoneyBillWave className="text-gray-500" />
                                <h3 className="text-sm font-semibold">Detalle del pago</h3>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs md:text-sm mt-2">
                                {/* Monto */}
                                <div className="flex flex-col">
                                    <span className="text-gray-500">Monto</span>
                                    <span className="text-slate-800 text-sm md:text-base font-semibold">
                                        {formattedAmount}{' '}
                                        <span
                                            className={`font-normal ${isBOB ? 'text-slate-700' : 'text-amber-700'
                                                }`}
                                        >
                                            {currency}
                                        </span>
                                    </span>
                                </div>

                                {/* Estado del pago */}
                                <div className="flex flex-col">
                                    <span className="text-gray-500">Estado del pago</span>
                                    <span className={`text-sm font-medium ${paymentStatusClass}`}>
                                        {getStatusLabel(paymentStatus)}
                                    </span>
                                </div>

                                {terms && (
                                    <div className="flex flex-col sm:col-span-2">
                                        <span className="text-gray-500">Condiciones de la compra</span>
                                        <span className="text-slate-800">
                                            {terms.label} · {terms.tinkus} Tinkus
                                            {terms.duration_months ? ` · ${terms.duration_months} mes(es)` : ''}
                                        </span>
                                    </div>
                                )}
                                {/* Tipo de destino */}
                                <div className="flex flex-col">
                                    <span className="text-gray-500">Tipo de destino</span>
                                    <span className="text-slate-800">
                                        {getTypeLabel(tx.type)}
                                    </span>
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-gray-500">Número de pago</span>
                                    <span className="text-slate-800">#{tx.paymentId ?? tx.payment_id ?? '—'}</span>
                                </div>
                            </div>
                        </section>

                        {/* Usuario */}
                        <section
                            className="bg-white rounded-xl border p-4 space-y-3"
                            style={{ borderColor: UI.border }}
                        >
                            <div className="flex items-center gap-2 text-gray-700">
                                <FaUser className="text-gray-500" />
                                <h3 className="text-sm font-semibold">Usuario</h3>
                            </div>

                            {user ? (
                                <>
                                    <div className="mt-2 flex items-start gap-4">
                                        {/* Avatar */}
                                        <div className="relative w-14 h-14 shrink-0">
                                            {user.photo ? (
                                                <img
                                                    src={user.photo}
                                                    alt="Foto de perfil"
                                                    className="w-14 h-14 rounded-full object-cover border-2 border-[#0077B6]/40 shadow-sm"
                                                />
                                            ) : (
                                                <div className="w-14 h-14 rounded-full bg-[#0077B6]/10 text-[#0077B6] flex items-center justify-center text-lg font-semibold border border-[#0077B6]/20">
                                                    {initials}
                                                </div>
                                            )}
                                        </div>

                                        {/* Info en dos columnas */}
                                        <div className="flex-1">
                                            <p className="font-semibold text-gray-900 text-sm md:text-base">
                                                {fullName}
                                            </p>

                                            <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-[11px] md:text-xs">
                                                {/* Columna 1 */}
                                                <div className="space-y-1">
                                                    <p className="text-gray-500">
                                                        Usuario:{' '}
                                                        <span className="font-mono text-gray-800">
                                                            {username}
                                                        </span>
                                                        {user.user_type && (
                                                            <span className="ml-2 px-2 py-[2px] rounded-full bg-blue-50 text-blue-600 text-[9px] font-semibold uppercase">
                                                                {user.user_type}
                                                            </span>
                                                        )}
                                                    </p>

                                                    {email && (
                                                        <p className="flex items-center gap-1 text-gray-700">
                                                            <FaEnvelope className="text-gray-400" />
                                                            <span>{email}</span>
                                                        </p>
                                                    )}

                                                    {phone && (
                                                        <p className="flex items-center gap-1 text-gray-700">
                                                            <FaPhone className="text-gray-400" />
                                                            <span>{phone}</span>
                                                        </p>
                                                    )}

                                                    {/* Saldo Tinku */}
                                                    {coinBalance != null && !Number.isNaN(coinBalance) && (
                                                        <p className="text-gray-600">
                                                            <span className="font-semibold">
                                                                Saldo Tinku:{' '}
                                                            </span>
                                                            <span
                                                                className={`font-semibold ${coinBalance > 0
                                                                    ? 'text-emerald-600'
                                                                    : 'text-slate-700'
                                                                    }`}
                                                            >
                                                                {coinBalance} Tinku
                                                            </span>
                                                        </p>
                                                    )}
                                                </div>

                                                {/* Columna 2 */}
                                                <div className="space-y-1">
                                                    {user.address && (
                                                        <p className="text-gray-600">
                                                            <span className="font-semibold">
                                                                Dirección:{' '}
                                                            </span>
                                                            {user.address}
                                                        </p>
                                                    )}

                                                    {user.ci && (
                                                        <p className="text-gray-600">
                                                            <span className="font-semibold">C.I.: </span>
                                                            {user.ci}
                                                        </p>
                                                    )}

                                                    <p className="text-gray-500">
                                                        Estado:{' '}
                                                        <span
                                                            className={`font-semibold ${userIsActive
                                                                ? 'text-green-600'
                                                                : 'text-red-600'
                                                                }`}
                                                        >
                                                            {userIsActive
                                                                ? 'Activo'
                                                                : 'Inactivo'}
                                                        </span>
                                                    </p>

                                                    {user.created_at && (
                                                        <p className="text-gray-500">
                                                            Creado el:{' '}
                                                            {new Date(
                                                                user.created_at
                                                            ).toLocaleDateString('es-BO')}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <p className="mt-1 text-[11px] text-gray-400 italic">
                                    No se encontró información detallada del usuario.
                                </p>
                            )}
                        </section>

                        {/* Comprobante */}
                        <section
                            className="bg-white rounded-xl border p-4 space-y-2"
                            style={{ borderColor: UI.border }}
                        >
                            <div className="flex items-center gap-2 text-gray-700">
                                <FaImage className="text-gray-500" />
                                <h3 className="text-sm font-semibold">
                                    Comprobante de pago
                                </h3>
                            </div>

                            <div className="flex flex-col items-center">
                                {proofUrl ? (
                                    <>
                                        <img
                                            src={proofUrl}
                                            alt="Comprobante"
                                            onClick={() => setShowProof(true)}
                                            className="h-56 object-contain rounded-xl border bg-white shadow cursor-pointer hover:scale-[1.02] transition"
                                        />

                                        <p className="mt-2 text-xs text-gray-500 text-center">
                                            Click para ampliar imagen
                                        </p>
                                    </>
                                ) : (
                                    <div className="h-44 w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-400">
                                        <FaImage className="text-2xl mb-2" />
                                        <span className="text-sm">
                                            {tx.payment?.method === 'gateway'
                                                ? 'Pago procesado mediante pasarela'
                                                : 'Sin comprobante'}
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 text-xs md:text-sm">
                                <div className="flex flex-col">
                                    <span className="text-gray-700 font-medium">
                                        Fecha de solicitud
                                    </span>

                                    <span className="text-gray-900 text-sm">
                                        {formattedDate || '—'}
                                    </span>
                                </div>

                                <div className="flex flex-col">
                                    <span className="text-gray-700 font-medium">
                                        Última actualización
                                    </span>

                                    <span className="text-gray-900 text-sm">
                                        {formattedUpdated || '—'}
                                    </span>
                                </div>
                            </div>
                        </section>

                        {/* Comentario */}
                        <section
                            className="bg-white rounded-xl border p-4 space-y-2"
                            style={{ borderColor: UI.border }}
                        >
                            <div className="flex items-center gap-2 text-gray-700">
                                <FaCommentDots className="text-gray-500" />
                                <h3 className="text-sm font-semibold">Comentario</h3>
                            </div>
                            <p className="mt-1 text-xs md:text-sm text-gray-700 whitespace-pre-wrap">
                                {tx.comment || 'Sin comentario'}
                            </p>
                        </section>
                    </div>

                    {/* Footer: acciones */}
                    <div
                        className="px-5 py-3 border-t bg-white flex items-center justify-between gap-3"
                        style={{ borderColor: UI.border }}
                    >
                        <p className="text-[11px] text-gray-500">
                            Solo se pueden aprobar o rechazar transacciones en estado{' '}
                            <span className="font-semibold">Pendiente</span> y moneda{' '}
                            <span className="font-semibold">BOB</span>.
                        </p>

                        {isPending && !action && (
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={isSaving || !isBOB}
                                    onClick={() => setAction('reject')}
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-red-500 text-red-600 hover:bg-red-50 disabled:opacity-60 disabled:cursor-not-allowed"
                                >
                                    {isSaving ? 'Procesando...' : 'Rechazar'}
                                </button>
                                <button
                                    type="button"
                                    disabled={isSaving || !isBOB}
                                    onClick={() => setAction('approve')}
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed"
                                    style={{ backgroundColor: UI.primary }}
                                >
                                    {isSaving ? 'Procesando...' : 'Aprobar'}
                                </button>
                            </div>
                        )}
                    </div>
                    {isPending && action === 'approve' && (
                        <div className="border-t border-emerald-200 bg-emerald-50 px-5 py-4">
                            <p className="text-sm font-semibold text-emerald-900">
                                ¿Confirmas que verificaste el monto, el usuario y el comprobante?
                            </p>
                            {tx.payment?.bank_reference && <p className="text-sm">Referencia registrada: {tx.payment.bank_code} · {tx.payment.bank_reference}</p>}
                            <label className="mt-3 block text-sm">Banco / entidad
                                <input value={bankCode} onChange={event => setBankCode(event.target.value)} maxLength={40} className="mt-1 w-full rounded border bg-white p-2 text-slate-900" />
                            </label>
                            <label className="mt-3 block text-sm">Referencia de la transferencia verificada
                                <input value={bankReference} onChange={event => setBankReference(event.target.value)} maxLength={80} className="mt-1 w-full rounded border bg-white p-2 text-slate-900" />
                            </label>
                            <div className="mt-3 flex justify-end gap-2">
                                <button type="button" disabled={isSaving} onClick={() => setAction(null)} className="rounded-lg border bg-white px-3 py-2 text-xs font-semibold">Cancelar</button>
                                <button type="button" disabled={isSaving || !isBOB || bankCode.trim().length < 2 || bankReference.trim().length < 4} onClick={() => onApprove?.(tx, { bank_code: bankCode, bank_reference: bankReference })} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">
                                    {isSaving ? 'Procesando...' : 'Confirmar aprobación'}
                                </button>
                            </div>
                        </div>
                    )}
                    {isPending && action === 'reject' && (
                        <div className="border-t border-red-200 bg-red-50 px-5 py-4">
                            <label htmlFor="payment-rejection-reason" className="text-sm font-semibold text-red-900">Motivo del rechazo</label>
                            <textarea id="payment-rejection-reason" value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} maxLength={500} rows={3} className="mt-2 w-full rounded-lg border border-red-200 bg-white p-3 text-sm outline-none" placeholder="Explica el motivo al usuario…" />
                            <p className="mt-1 text-right text-xs text-slate-500">{rejectionReason.length}/500</p>
                            <div className="mt-2 flex justify-end gap-2">
                                <button type="button" disabled={isSaving} onClick={() => setAction(null)} className="rounded-lg border bg-white px-3 py-2 text-xs font-semibold">Cancelar</button>
                                <button type="button" disabled={isSaving || !isBOB || !rejectionReason.trim()} onClick={() => onReject?.(tx, rejectionReason.trim())} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">
                                    {isSaving ? 'Procesando...' : 'Confirmar rechazo'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* OVERLAY PARA AMPLIAR COMPROBANTE */}
            {showProof && proofUrl && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
                    onClick={() => setShowProof(false)}
                >
                    <div
                        className="bg-white rounded-2xl shadow-xl p-4 max-w-5xl max-h-[90vh] overflow-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <img
                            src={proofUrl}
                            alt="Comprobante ampliado"
                            className="max-w-full max-h-[80vh] object-contain rounded-lg"
                        />

                        <div className="mt-4 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setShowProof(false)}
                                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                            >
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
