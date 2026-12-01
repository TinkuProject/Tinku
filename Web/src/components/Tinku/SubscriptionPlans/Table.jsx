'use client';

import {
    FaSyncAlt,
    FaEdit,
    FaTrashAlt,
    FaToggleOn,
    FaToggleOff,
    FaRedoAlt,
    FaImage,
} from 'react-icons/fa';

export default function Table({
    UI,
    rows = [],
    loading,
    onRefresh,
    onEditById,
    onSoftDeleteById,
    onToggleActiveById,
    onImageClick,
    rowUpdatingId,
}) {

    const isActive = (status) => {
        return status === 'active' || status === 1 || status === true;
    };

    const statusInfo = (status) => {
        if (status === 'archived') {
            return {
                label: 'Archivado',
                className: 'bg-slate-200 text-slate-700 border-slate-300',
            };
        }

        if (isActive(status)) {
            return {
                label: 'Activo',
                className: 'bg-green-100 text-green-700 border-green-300',
            };
        }

        return {
            label: 'Inactivo',
            className: 'bg-amber-100 text-amber-700 border-amber-300',
        };
    };

    return (
        <div
            className="bg-white border rounded-xl shadow-sm overflow-hidden"
            style={{ borderColor: UI.border }}
        >
            {/* Toolbar */}
            <div
                className="flex items-center justify-between px-4 py-3 border-b bg-sky-50"
                style={{ borderColor: UI.border }}
            >
                <div className="text-sm font-semibold text-slate-800">
                    <span className="text-[#0077B6] font-bold">
                        Planes
                    </span>{' '}
                    · {rows.length} registro
                    {rows.length === 1 ? '' : 's'}
                </div>

                <button
                    type="button"
                    onClick={onRefresh}
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-white font-semibold shadow-sm transition disabled:opacity-60 disabled:cursor-not-allowed"
                    style={{ backgroundColor: UI.primary }}
                    onMouseOver={(e) =>
                    (e.currentTarget.style.backgroundColor =
                        UI.primaryHover)
                    }
                    onMouseOut={(e) =>
                    (e.currentTarget.style.backgroundColor =
                        UI.primary)
                    }
                >
                    <FaSyncAlt
                        className={loading ? 'animate-spin' : ''}
                    />

                    {loading
                        ? 'Actualizando…'
                        : 'Recargar'}
                </button>
            </div>

            {/* Tabla */}
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm text-slate-800">
                    <thead className="bg-sky-100 font-semibold text-slate-900">
                        <tr>
                            <th className="px-4 py-3 text-left">
                                Imagen
                            </th>

                            <th className="px-4 py-3 text-left">
                                Nombre
                            </th>

                            <th className="px-4 py-3 text-left">
                                Precio
                            </th>

                            <th className="px-4 py-3 text-left">
                                Moneda
                            </th>

                            <th className="px-4 py-3 text-left">
                                Tinku incluidas
                            </th>

                            <th className="px-4 py-3 text-left">
                                Duración
                            </th>

                            <th className="px-4 py-3 text-left">
                                Estado
                            </th>

                            <th className="px-4 py-3 text-right">
                                Acciones
                            </th>
                        </tr>
                    </thead>

                    <tbody className="[&>tr:nth-child(odd)]:bg-slate-50">
                        {loading ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-4 py-6 text-center text-slate-500"
                                >
                                    Cargando…
                                </td>
                            </tr>
                        ) : rows.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={8}
                                    className="px-4 py-6 text-center text-slate-500"
                                >
                                    Sin resultados.
                                </td>
                            </tr>
                        ) : (
                            rows.map((p) => {
                                const active = isActive(
                                    p.status
                                );
                                const archived = p.status === 'archived';
                                const updating = Number(rowUpdatingId) === Number(p.id);
                                const state = statusInfo(p.status);

                                return (
                                    <tr
                                        key={p.id}
                                        className="border-t hover:bg-slate-100 transition"
                                        style={{
                                            borderColor:
                                                UI.border,
                                        }}
                                    >
                                        {/* Imagen */}
                                        <td className="px-4 py-3">
                                            {p.image_url ? (
                                                <img
                                                    src={
                                                        p.image_url
                                                    }
                                                    alt={
                                                        p.name
                                                    }
                                                    className="h-14 w-20 object-cover rounded-lg border border-slate-300 cursor-pointer hover:scale-105 transition"
                                                    onClick={() =>
                                                        onImageClick?.(
                                                            p.image_url
                                                        )
                                                    }
                                                />
                                            ) : (
                                                <div className="h-14 w-20 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-slate-400">
                                                    <FaImage />
                                                </div>
                                            )}
                                        </td>

                                        {/* Nombre */}
                                        <td className="px-4 py-3 font-semibold text-slate-800">
                                            {p.name}
                                        </td>

                                        {/* Precio */}
                                        <td className="px-4 py-3">
                                            <span className="font-medium">
                                                {Number(
                                                    p.price || 0
                                                ).toFixed(
                                                    2
                                                )}
                                            </span>
                                        </td>

                                        {/* Currency */}
                                        <td className="px-4 py-3">
                                            <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                                                {p.currency ||
                                                    'BOB'}
                                            </span>
                                        </td>

                                        {/* Included tinku */}
                                        <td className="px-4 py-3">
                                            {p.included_tinku !=
                                                null ? (
                                                <span className="font-medium text-sky-700">
                                                    {
                                                        p.included_tinku
                                                    }{' '}
                                                    Tinku
                                                </span>
                                            ) : (
                                                <span className="text-slate-400 italic">
                                                    —
                                                </span>
                                            )}
                                        </td>

                                        {/* Duration */}
                                        <td className="px-4 py-3">
                                            {p.duration_months !=
                                                null ? (
                                                <span>
                                                    {
                                                        p.duration_months
                                                    }{' '}
                                                    mes
                                                    {p.duration_months ===
                                                        1
                                                        ? ''
                                                        : 'es'}
                                                </span>
                                            ) : (
                                                <span className="text-slate-400 italic">
                                                    —
                                                </span>
                                            )}
                                        </td>

                                        {/* Estado */}
                                        <td className="px-4 py-3">
                                            <span
                                                className={`px-2 py-1 text-xs rounded-full border font-medium flex items-center gap-1 w-fit ${state.className}`}
                                            >
                                                {active ? (
                                                    <FaToggleOn className="text-green-600" />
                                                ) : (
                                                    <FaToggleOff className="text-gray-500" />
                                                )}

                                                {state.label}
                                            </span>
                                        </td>

                                        {/* Acciones */}
                                        <td className="px-4 py-3 text-right">
                                            <div className="inline-flex gap-2 flex-wrap justify-end">
                                                {/* Editar */}
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onEditById?.(
                                                            p.id
                                                        )
                                                    }
                                                    disabled={updating || archived}
                                                    className="px-3 py-1.5 rounded-lg border font-semibold text-sky-700 hover:bg-sky-100 flex items-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
                                                    style={{
                                                        borderColor:
                                                            UI.primary,
                                                    }}
                                                >
                                                    <FaEdit />
                                                    Editar
                                                </button>

                                                {/* Soft delete */}
                                                {!archived && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onSoftDeleteById?.(p.id)}
                                                        disabled={updating}
                                                        className="px-3 py-1.5 rounded-lg font-semibold text-white hover:opacity-90 flex items-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
                                                        style={{ backgroundColor: UI.danger }}
                                                    >
                                                        <FaTrashAlt />
                                                        {updating ? 'Procesando…' : 'Archivar'}
                                                    </button>
                                                )}

                                                {/* Toggle */}
                                                {!archived && <button
                                                    type="button"
                                                    onClick={() =>
                                                        onToggleActiveById?.(
                                                            p.id
                                                        )
                                                    }
                                                    disabled={updating}
                                                    className={`px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed ${active
                                                            ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-300'
                                                            : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-300'
                                                        }`}
                                                >
                                                    {active ? (
                                                        <FaRedoAlt />
                                                    ) : (
                                                        <FaToggleOn />
                                                    )}

                                                    {active
                                                        ? 'Desactivar'
                                                        : 'Activar'}
                                                </button>}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
