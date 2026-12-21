'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import {
  FaBolt, FaBoxOpen, FaBus, FaCalendarAlt, FaCheckCircle, FaClock,
  FaCoins, FaExclamationTriangle, FaListAlt, FaMapMarkerAlt,
  FaMoneyBillWave, FaRedo, FaStore, FaTimesCircle, FaUserShield,
  FaUsers, FaWarehouse,
} from 'react-icons/fa';
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useUser } from '@/context/UserContext';

const roleLabels = { user: 'Usuario', partner: 'Socio', admin: 'Administrador', master: 'Master' };
const numberFormat = new Intl.NumberFormat('es-BO');
const moneyFormat = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function Dashboard() {
  const {user}=useUser();
  return <DashboardView key={`${user?.id || ''}:${user?.role || ''}`} />;
}

function DashboardView() {
  const { user, loading: sessionLoading, apiFetch } = useUser();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch('/home-dashboard', { method: 'GET' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.message || body?.error || 'No se pudo cargar el dashboard.');
      setData(body);
    } catch (requestError) {
      setError(requestError?.message || 'No se pudo conectar con el servidor.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (!sessionLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) loadDashboard();
  }, [user, sessionLoading, router, loadDashboard]);

  const profile = user?.profile || user;
  const displayName = profile?.username || [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || profile?.email || user?.email || 'Usuario';
  const role = user?.role || profile?.role;

  if (sessionLoading || (!data && loading)) return <DashboardState text="Cargando indicadores del sistema…" />;
  if (error && !data) return <DashboardState error={error} onRetry={loadDashboard} />;

  if (data?.mode === 'partner') {
    return <div className="p-4 md:p-8 space-y-6">
      <DashboardHeader name={displayName} role={role} loading={loading} onReload={loadDashboard} />
      {error && <InlineError message={error} />}
      <PartnerDashboard data={data} />
      <EngagementPanel data={data.engagement} />
    </div>;
  }

  const dashboard = data?.admin;
  if (!dashboard) return <DashboardState error="La API no devolvió un resumen administrativo válido." onRetry={loadDashboard} />;

  return <div className="p-4 md:p-8 space-y-6">
    <DashboardHeader name={displayName} role={role} loading={loading} onReload={loadDashboard} generatedAt={dashboard.generated_at} />
    <EngagementPanel data={data.engagement} />
    {error && <InlineError message={error} />}

    <Section title="Resumen general" subtitle="Estado actual de las principales áreas de Tinku.">
      <CardGrid>
        <Metric label="Usuarios totales" value={dashboard.general.users} icon={<FaUsers />} tone="sky" />
        <Metric label="Socios" value={dashboard.general.partners} icon={<FaUserShield />} tone="violet" />
        <Metric label="Negocios activos" value={dashboard.general.active_businesses} icon={<FaStore />} tone="emerald" />
        <Metric label="Eventos activos" value={dashboard.general.active_events} icon={<FaCalendarAlt />} tone="amber" />
        <Metric label="Líneas activas" value={dashboard.general.active_transport_lines} icon={<FaBus />} tone="lime" />
        <Metric label="Lugares activos" value={dashboard.general.active_places} icon={<FaMapMarkerAlt />} tone="rose" />
        <Metric label="Categorías" value={dashboard.general.categories} icon={<FaListAlt />} tone="indigo" />
        <Metric label="Puntos de recarga" value={dashboard.general.active_charging_points} icon={<FaBolt />} tone="yellow" />
      </CardGrid>
    </Section>

    <Section title={`Tareas pendientes (${numberFormat.format(dashboard.pending.total)})`} subtitle="Elementos que requieren revisión o atención administrativa." alert={dashboard.pending.total > 0}>
      <CardGrid>
        <Metric label="Negocios" value={dashboard.pending.businesses} icon={<FaStore />} tone="amber" />
        <Metric label="Eventos" value={dashboard.pending.events} icon={<FaCalendarAlt />} tone="amber" />
        <Metric label="Almacenes" value={dashboard.pending.warehouses} icon={<FaWarehouse />} tone="amber" />
        <Metric label="Reclamaciones" value={dashboard.pending.claims} icon={<FaExclamationTriangle />} tone="orange" />
        <Metric label="Pagos" value={dashboard.pending.payments} icon={<FaMoneyBillWave />} tone="rose" />
        <Metric label="Actualizaciones" value={dashboard.pending.updates} icon={<FaClock />} tone="sky" />
      </CardGrid>
      {dashboard.pending.payments > 0 && <p className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">El pago pendiente más antiguo lleva {dashboard.pending.oldest_payment_days} día(s) esperando revisión.</p>}
    </Section>

    <Section title="Economía Tinku" subtitle="Valores calculados en la API a partir de pagos y transacciones registrados.">
      <CardGrid>
        <Metric label="Ingresos aprobados" value={`Bs ${moneyFormat.format(dashboard.economy.revenue_bob)}`} icon={<FaMoneyBillWave />} tone="emerald" />
        <Metric label="Ingresos últimos 30 días" value={`Bs ${moneyFormat.format(dashboard.economy.revenue_last_30_days)}`} icon={<FaCheckCircle />} tone="sky" />
        <Metric label="Tinkus vendidos" value={dashboard.economy.tinkus_sold} icon={<FaCoins />} tone="amber" />
        <Metric label="Valor ponderado por Tinku" value={`Bs ${moneyFormat.format(dashboard.economy.weighted_bob_per_tinku)}`} icon={<FaBolt />} tone="violet" />
      </CardGrid>
      <RevenueComparison economy={dashboard.economy} />
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <SmallMetric label="Pagos aprobados" value={dashboard.economy.approved_payments} icon={<FaCheckCircle />} />
        <SmallMetric label="Pagos pendientes" value={dashboard.economy.pending_payments} icon={<FaClock />} />
        <SmallMetric label="Pagos rechazados" value={dashboard.economy.rejected_payments} icon={<FaTimesCircle />} />
        <SmallMetric label="Paquetes activos" value={dashboard.economy.active_packages} icon={<FaBoxOpen />} />
        <SmallMetric label="Planes activos" value={dashboard.economy.active_plans} icon={<FaUserShield />} />
      </div>
    </Section>

    <Section title="Actividad de los últimos 7 días" subtitle="Altas diarias e ingresos aprobados por fecha.">
      <div className="grid gap-5 xl:grid-cols-2">
        <Chart title="Nuevos registros"><ResponsiveContainer width="100%" height={280}><LineChart data={dashboard.trend}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" tickFormatter={shortDate} /><YAxis allowDecimals={false} /><Tooltip labelFormatter={longDate} /><Legend /><Line type="monotone" dataKey="users" name="Usuarios" stroke="#0284c7" strokeWidth={2} /><Line type="monotone" dataKey="businesses" name="Negocios" stroke="#059669" strokeWidth={2} /><Line type="monotone" dataKey="events" name="Eventos" stroke="#d97706" strokeWidth={2} /></LineChart></ResponsiveContainer></Chart>
        <Chart title="Ingresos aprobados (BOB)"><ResponsiveContainer width="100%" height={280}><BarChart data={dashboard.trend}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" tickFormatter={shortDate} /><YAxis /><Tooltip labelFormatter={longDate} formatter={(value) => [`Bs ${moneyFormat.format(value)}`, 'Ingresos']} /><Bar dataKey="revenue_bob" name="Ingresos" fill="#0ea5e9" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></Chart>
      </div>
    </Section>

    <Section title="Calidad de datos" subtitle="Registros que conviene completar o corregir.">
      <div className="grid gap-4 md:grid-cols-3">
        <QualityAlert label="Lugares activos sin imágenes" value={dashboard.quality.places_without_images} />
        <QualityAlert label="Negocios sin contacto" value={dashboard.quality.businesses_without_contact} />
        <QualityAlert label="Eventos vencidos aún activos" value={dashboard.quality.expired_active_events} />
      </div>
    </Section>
  </div>;
}

function EngagementPanel({data}) {
  if(!data)return null;
  const actions=data.actions || {};
  return <Section title="Alcance y acciones · últimos 30 días" subtitle="Interacciones acumuladas; no representan visitantes únicos.">
    <CardGrid>
      <Metric label="Tarjetas vistas" value={actions.impression || 0} icon={<FaStore/>} tone="sky"/>
      <Metric label="Exposición con impulso" value={actions.boost_impression || 0} icon={<FaBolt/>} tone="violet"/>
      <Metric label="Aperturas de ficha y productos" value={data.detail_views} icon={<FaStore/>} tone="emerald"/>
      <Metric label="Clics en WhatsApp" value={actions.whatsapp || 0} icon={<FaUsers/>} tone="sky"/>
      <Metric label="Cómo llegar" value={actions.directions || 0} icon={<FaMapMarkerAlt/>} tone="amber"/>
      <Metric label="Clics en sitio web" value={actions.website || 0} icon={<FaListAlt/>} tone="sky"/>
      <Metric label="Accesos a Marketplace" value={actions.marketplace || 0} icon={<FaBoxOpen/>} tone="violet"/>
      <Metric label="Pedidos entregados" value={data.delivered_orders} icon={<FaCheckCircle/>} tone="emerald"/>
    </CardGrid>
    <p className="mt-3 text-xs text-slate-600">Período UTC. Pedidos creados en el período y ya entregados. No se atribuyen ventas a un impulso. Las nuevas acciones se registran desde las versiones de App que las incorporan.</p>
  </Section>;
}

function DashboardHeader({ name, role, loading, onReload, generatedAt }) {
  return <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-3xl font-bold text-sky-700">Dashboard Tinku</h1><p className="mt-2 text-lg text-slate-800">Bienvenido, <strong>{name}</strong></p><p className="text-sm text-slate-500">Rol: {roleLabels[role] || 'No definido'}</p>{generatedAt && <p className="mt-1 text-xs text-slate-400">Actualizado: {new Date(generatedAt).toLocaleString('es-BO')}</p>}</div><button type="button" onClick={onReload} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"><FaRedo className={loading ? 'animate-spin' : ''} /> {loading ? 'Actualizando…' : 'Recargar'}</button></header>;
}

function PartnerDashboard({ data }) {
  return <div className="grid gap-6 xl:grid-cols-2"><Section title="Ventas y publicaciones"><CardGrid compact><Metric label="Ventas totales" value={data.partner?.total_sales} icon={<FaMoneyBillWave />} tone="sky" /><Metric label="Ventas activas" value={data.partner?.active_sales} icon={<FaClock />} tone="amber" /><Metric label="Ventas entregadas" value={data.partner?.delivered_sales} icon={<FaCheckCircle />} tone="emerald" /><Metric label="Publicaciones activas" value={data.partner?.active_publications} icon={<FaBoxOpen />} tone="violet" /></CardGrid></Section><Section title="Almacenes y tareas"><CardGrid compact><Metric label="Almacenes" value={data.warehouse?.owned} icon={<FaWarehouse />} tone="sky" /><Metric label="Recepciones pendientes" value={data.warehouse?.pending_receptions} icon={<FaClock />} tone="amber" /><Metric label="Envíos entrantes" value={data.warehouse?.incoming_shipments} icon={<FaBus />} tone="violet" /><Metric label="Tareas pendientes" value={data.partner?.pending_tasks} icon={<FaExclamationTriangle />} tone="rose" /></CardGrid></Section></div>;
}

function RevenueComparison({ economy }) {
  const current = Number(economy.revenue_last_30_days || 0);
  const previous = Number(economy.revenue_previous_30_days || 0);
  const change = previous > 0 ? ((current - previous) / previous) * 100 : null;
  return <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">Periodo anterior: <strong>Bs {moneyFormat.format(previous)}</strong>. {change === null ? 'Aún no hay una base anterior para comparar.' : <span className={change >= 0 ? 'text-emerald-700' : 'text-red-700'}>{change >= 0 ? '+' : ''}{change.toFixed(1)}% frente a los 30 días anteriores.</span>}</div>;
}

function Section({ title, subtitle, children, alert = false }) { return <section className={`rounded-xl border bg-white p-5 shadow-sm ${alert ? 'border-amber-200' : 'border-slate-200'}`}><div className="mb-4"><h2 className="text-xl font-semibold text-slate-800">{title}</h2>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>{children}</section>; }
function CardGrid({ children, compact = false }) { return <div className={`grid gap-4 sm:grid-cols-2 ${compact ? '' : 'lg:grid-cols-4'}`}>{children}</div>; }
const tones = { sky: 'text-sky-600', violet: 'text-violet-600', emerald: 'text-emerald-600', amber: 'text-amber-600', lime: 'text-lime-600', rose: 'text-rose-600', indigo: 'text-indigo-600', yellow: 'text-yellow-600', orange: 'text-orange-600' };
function Metric({ label, value, icon, tone }) { return <div className="flex min-w-0 items-center gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3"><div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white shadow-sm ${tones[tone] || tones.sky}`}>{icon}</div><div className="min-w-0"><p className="text-xs text-slate-500">{label}</p><p className="truncate text-xl font-bold text-slate-900">{typeof value === 'number' ? numberFormat.format(value) : value ?? 0}</p></div></div>; }
function SmallMetric({ label, value, icon }) { return <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3"><span className="text-sky-600">{icon}</span><div><p className="text-xs text-slate-500">{label}</p><p className="font-semibold text-slate-900">{numberFormat.format(value || 0)}</p></div></div>; }
function QualityAlert({ label, value }) { const hasIssue = Number(value) > 0; return <div className={`rounded-lg border p-4 ${hasIssue ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}><div className="flex items-center gap-2 font-semibold text-slate-800">{hasIssue ? <FaExclamationTriangle className="text-amber-600" /> : <FaCheckCircle className="text-emerald-600" />}{label}</div><p className="mt-2 text-2xl font-bold text-slate-900">{numberFormat.format(value || 0)}</p></div>; }
function Chart({ title, children }) { return <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><h3 className="mb-3 font-semibold text-slate-700">{title}</h3>{children}</div>; }
function InlineError({ message }) { return <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{message} Se mantienen los últimos datos disponibles.</div>; }
function DashboardState({ text, error, onRetry }) { return <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center"><div className={error ? 'text-red-600' : 'text-slate-500'}>{error || text}</div>{onRetry && <button type="button" onClick={onRetry} className="rounded-lg bg-sky-700 px-4 py-2 font-semibold text-white"><FaRedo className="mr-2 inline" />Reintentar</button>}</div>; }
function shortDate(value) { return new Date(`${value}T00:00:00`).toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit' }); }
function longDate(value) { return new Date(`${value}T00:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'long' }); }
