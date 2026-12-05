// src/components/User/User.jsx
'use client';

import React, { useMemo, useState } from 'react';
import {
  FaSync,
  FaChevronLeft,
  FaChevronRight,
  FaSearch,
  FaEye,
  FaEdit,
  FaPowerOff,
  FaTrash,
  FaUserPlus,
  FaTimes,
} from 'react-icons/fa';

import RegisterUser from '../Admin/RegisterUser';
import UpdateUser from '../Admin/UpdateUser';
import useUsers, { PAGE_SIZE } from '@/hooks/useUsers';
import { useUser } from '@/context/UserContext';

const ROLE_LABEL = {
  user: 'Usuario',
  partner: 'Socio',
  admin: 'Administrador',
  master: 'Master',
};

function isActiveStatus(status) {
  return status === 'active' || status === 1 || status === true;
}

function isSystemAccount(user) {
  return String(user?.email || '').toLowerCase().endsWith('@tinku.local');
}

function formatDate(value) {
  if (!value) return 'No registrado';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'No registrado'
    : date.toLocaleString('es-BO');
}

export default function User() {
  const { user: currentUser } = useUser();
  const {
    filteredUsers,
    pageRows,
    loading,
    err,


    searchText,
    setSearchText,
    roleFilter,
    setRoleFilter,
    statusFilter,
    setStatusFilter,

    currentPage,
    totalPages,
    goToPage,
    prevPage,
    nextPage,
    fetchUsers,
    rowSavingId,
    handleToggleActiveById,
    handleDeleteById,
    handleActivatePartnerById,
  } = useUsers();

  const [showModal, setShowModal] = useState(false);
  const [viewingUser, setViewingUser] = useState(null);
  const [editingUser, setEditingUser] = useState(null);

  const columns = useMemo(
    () => [
      { key: 'first_name', label: 'Nombre' },
      { key: 'last_name', label: 'Apellido' },
      { key: 'email', label: 'Correo' },
      { key: 'phone', label: 'Teléfono' },
      { key: 'role', label: 'Rol' },
      { key: 'status', label: 'Estado' },
      { key: 'actions', label: 'Acciones' },
    ],
    []
  );

  return (
    <div className="p-4 md:p-6 lg:p-10 bg-[#F8F9FA] shadow-md rounded-lg overflow-x-auto">
      <div className="min-w-[1024px]">
        <div className="flex items-center gap-3 mb-6">
          <h1 className="text-3xl font-bold text-[#0077B6] flex-1">
            Gestión de Usuarios
          </h1>

          <button
            type="button"
            onClick={() => fetchUsers({ notify: true })}
            disabled={loading}
            className="flex items-center gap-2 bg-slate-200 text-slate-800 px-3 py-2 rounded-md hover:bg-slate-300 transition disabled:opacity-60 disabled:cursor-not-allowed"
            title="Recargar"
          >
            <FaSync className={loading ? 'animate-spin' : ''} />
            Recargar
          </button>

          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="bg-[#0077B6] text-white px-4 py-2 rounded-md hover:bg-[#005f92] transition font-semibold"
          >
            Crear Usuario
          </button>
        </div>

        <div className="mb-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input data-guide="search"
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Buscar por nombre, apellido, correo, teléfono…"
              className="w-full pl-10 pr-3 py-2 rounded-md border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0077B6]"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0077B6]"
          >
            <option value="all">Todos los roles</option>
            <option value="user">Usuario</option>
            <option value="partner">Socio</option>
            <option value="admin">Administrador</option>
            <option value="master">Master</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0077B6]"
          >
            <option value="all">Todos los estados</option>
            <option value="active">Activos</option>
            <option value="inactive">Inactivos</option>
          </select>
        </div>

        {err && <p className="mb-3 text-sm text-red-600">{err}</p>}

        {loading ? (
          <div className="py-10 text-center text-slate-500">
            Cargando usuarios…
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-10 text-center text-slate-500">
            No hay usuarios que coincidan.
          </div>
        ) : (
          <>
            <div className="border border-[#CBD5E0] rounded-md overflow-x-auto">
              <div className="max-h-[60vh] overflow-y-auto">
                <table className="min-w-[900px] md:min-w-full border-collapse">
                  <thead className="bg-[#E2E8F0] text-[#2D3748] font-semibold">
                    <tr>
                      {columns.map((c) => (
                        <th key={c.key} className="p-3 border border-[#CBD5E0]">
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {pageRows.map((u) => {
                      const role = u.role || u.user_type || '—';
                      const isActive = isActiveStatus(u.status);
                      const systemAccount = isSystemAccount(u);
                      const isCurrentUser =
                        String(u.id) === String(currentUser?.id);
                      const saving = String(rowSavingId) === String(u.id);

                      return (
                        <tr
                          key={u.id}
                          className="hover:bg-[#FFD70033] text-[#2D3748]"
                        >
                          <td className="p-2 border border-[#CBD5E0]">
                            {u.first_name || '—'}
                          </td>

                          <td className="p-2 border border-[#CBD5E0]">
                            {u.last_name || '—'}
                          </td>

                          <td className="p-2 border border-[#CBD5E0]">
                            <div className="flex items-center gap-2">
                              <span>{u.email || '—'}</span>
                              {systemAccount && (
                                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                  Sistema
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="p-2 border border-[#CBD5E0]">
                            {u.phone || '—'}
                          </td>

                          <td className="p-2 border border-[#CBD5E0]">
                            {ROLE_LABEL[role] || role}
                          </td>

                          <td className="p-2 border border-[#CBD5E0]">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-medium ${isActive
                                ? 'bg-green-100 text-green-700'
                                : 'bg-red-100 text-red-600'
                                }`}
                            >
                              {isActive ? 'Activo' : 'Inactivo'}
                            </span>
                          </td>

                          <td className="p-2 border border-[#CBD5E0]">
                            <div className="flex items-center justify-center gap-1">
                              <ActionButton
                                title="Ver detalles"
                                onClick={() => setViewingUser(u)}
                                className="text-sky-700 hover:bg-sky-50"
                              >
                                <FaEye />
                              </ActionButton>

                              <ActionButton
                                title={systemAccount ? 'Cuenta del sistema protegida' : 'Editar usuario'}
                                onClick={() => setEditingUser(u)}
                                disabled={systemAccount || saving}
                                className="text-blue-700 hover:bg-blue-50"
                              >
                                <FaEdit />
                              </ActionButton>

                              {role === 'user' && (
                                <ActionButton
                                  title="Convertir en socio"
                                  onClick={() => handleActivatePartnerById(u)}
                                  disabled={systemAccount || isCurrentUser || saving}
                                  className="text-emerald-700 hover:bg-emerald-50"
                                >
                                  <FaUserPlus />
                                </ActionButton>
                              )}

                              <ActionButton
                                title={
                                  systemAccount
                                    ? 'Cuenta del sistema protegida'
                                    : isCurrentUser
                                      ? 'No puedes cambiar tu propio estado'
                                      : isActive
                                        ? 'Desactivar usuario'
                                        : 'Activar usuario'
                                }
                                onClick={() => handleToggleActiveById(u)}
                                disabled={systemAccount || isCurrentUser || saving}
                                className={isActive ? 'text-amber-700 hover:bg-amber-50' : 'text-green-700 hover:bg-green-50'}
                              >
                                <FaPowerOff />
                              </ActionButton>

                              <ActionButton
                                title={
                                  systemAccount
                                    ? 'Cuenta del sistema protegida'
                                    : isCurrentUser
                                      ? 'No puedes eliminar tu propia cuenta'
                                      : 'Eliminar usuario'
                                }
                                onClick={() => handleDeleteById(u)}
                                disabled={systemAccount || isCurrentUser || saving}
                                className="text-rose-700 hover:bg-rose-50"
                              >
                                <FaTrash />
                              </ActionButton>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-4 flex flex-col md:flex-row items-center justify-between gap-3">
              <span className="text-sm text-slate-600">
                Mostrando{' '}
                <b>
                  {(currentPage - 1) * PAGE_SIZE + 1} –{' '}
                  {Math.min(currentPage * PAGE_SIZE, filteredUsers.length)}
                </b>{' '}
                de <b>{filteredUsers.length}</b>
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={prevPage}
                  disabled={currentPage === 1}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-[#0077B6] text-white hover:bg-[#005f92] disabled:bg-gray-300 disabled:cursor-not-allowed transition"
                >
                  <FaChevronLeft /> Anterior
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .slice(
                    Math.max(0, currentPage - 3),
                    Math.max(0, currentPage - 3) + 5
                  )
                  .map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => goToPage(p)}
                      className={`px-3 py-2 rounded-md font-semibold border transition ${p === currentPage
                        ? 'bg-[#4BAC5E] text-white border-[#4BAC5E]'
                        : 'bg-white text-[#0077B6] border-[#0077B6] hover:bg-[#E0F4FF]'
                        }`}
                    >
                      {p}
                    </button>
                  ))}

                <button
                  type="button"
                  onClick={nextPage}
                  disabled={currentPage === totalPages}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-[#0077B6] text-white hover:bg-[#005f92] disabled:bg-gray-300 disabled:cursor-not-allowed transition"
                >
                  Siguiente <FaChevronRight />
                </button>
              </div>
            </div>
          </>
        )}

        {showModal && (
          <div className="fixed inset-0 bg-black/40 flex justify-center items-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl">
              <RegisterUser
                onClose={() => setShowModal(false)}
                onRegistered={() => fetchUsers({ notify: true })}
              />
            </div>
          </div>
        )}

        {viewingUser && (
          <UserDetails user={viewingUser} onClose={() => setViewingUser(null)} />
        )}

        {editingUser && (
          <UpdateUser
            user={editingUser}
            onClose={() => setEditingUser(null)}
            onUpdated={() => fetchUsers({ notify: true })}
          />
        )}
      </div>
    </div>
  );
}

function ActionButton({ title, onClick, disabled = false, className = '', children }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white transition disabled:cursor-not-allowed disabled:opacity-35 ${className}`}
    >
      {children}
    </button>
  );
}

function UserDetails({ user, onClose }) {
  const role = user?.role || user?.user_type || '—';
  const active = isActiveStatus(user?.status);

  const fields = [
    ['Nombre', user?.first_name],
    ['Apellido', user?.last_name],
    ['Usuario', user?.username],
    ['Correo', user?.email],
    ['Teléfono', user?.phone],
    ['C.I.', user?.ci],
    ['Dirección', user?.address],
    ['Rol', ROLE_LABEL[role] || role],
    ['Estado', active ? 'Activo' : 'Inactivo'],
    ['Creado', formatDate(user?.created_at || user?.createdAt)],
    ['Actualizado', formatDate(user?.updated_at || user?.updatedAt)],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-2xl overflow-hidden rounded-xl bg-white shadow-2xl" role="dialog" aria-modal="true">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Detalle del usuario</h2>
            {isSystemAccount(user) && (
              <p className="mt-1 text-xs font-semibold text-slate-500">Cuenta interna del sistema</p>
            )}
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-slate-600 hover:bg-slate-200" aria-label="Cerrar">
            <FaTimes />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2">
          {fields.map(([label, value]) => (
            <div key={label} className={label === 'Dirección' ? 'sm:col-span-2' : ''}>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-1 break-words text-slate-800">{value || 'No registrado'}</p>
            </div>
          ))}
        </div>

        <div className="flex justify-end border-t border-slate-200 px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-md bg-[#0077B6] px-5 py-2 font-semibold text-white hover:bg-[#005f92]">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
