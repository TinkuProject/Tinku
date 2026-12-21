'use client';

import { useEffect, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useUser } from '@/context/UserContext';
import { ANALYTICS_POLICY } from '@/generated/analytics-policy';
import { getBusinessAnalytics } from '@/services/businessAnalyticsService';

const number = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 1 });
const date = value => new Intl.DateTimeFormat('es-BO', { timeZone: 'UTC' }).format(new Date(value));

export default function BusinessAnalytics(props) {
  const { user } = useUser();
  return <AnalyticsDialog key={`${user?.id}:${user?.role}:${props.business.id}`} {...props} />;
}

function AnalyticsDialog({ business, onClose }) {
  const { user, apiFetch } = useUser();
  const dialog = useRef(null);
  const [days, setDays] = useState(ANALYTICS_POLICY.defaultPeriod);
  const [metric, setMetric] = useState('detail_open');
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector('button')?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    setLoading(true);
    if (!user) {
      setError('Iniciá sesión para consultar las estadísticas.');
      setLoading(false);
      return () => controller.abort();
    }
    getBusinessAnalytics(apiFetch, business.id, days, controller.signal)
      .then(report => { if (!controller.signal.aborted) setData(report); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [apiFetch, user, business.id, days, retry]);

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
    if (event.key !== 'Tab') return;
    const elements = dialog.current.querySelectorAll('button:not([disabled]), select:not([disabled]), summary, [tabindex="0"]');
    const first = elements[0];
    const last = elements[elements.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first?.focus();
    }
  }

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6">
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="business-analytics-title"
      onKeyDown={handleKeyDown}
      className="max-h-[90dvh] w-full max-w-6xl overflow-y-auto rounded-2xl bg-slate-50 text-slate-900 shadow-xl">
      <header className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white p-4 sm:p-6">
        <div className="min-w-0">
          <h2 id="business-analytics-title" className="text-xl font-bold text-[#005f90]">Estadísticas del negocio</h2>
          {data && <p className="mt-1 break-words">{data.business.name}</p>}
        </div>
        <button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-slate-300 px-3 font-semibold hover:bg-slate-100">Cerrar</button>
      </header>
      <div className="space-y-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 font-semibold">Período
            <select value={days} onChange={e => setDays(Number(e.target.value))}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-slate-900">
              {ANALYTICS_POLICY.periods.map(n => <option key={n} value={n}>Últimos {n} días</option>)}
            </select>
          </label>
          <button type="button" disabled={loading} onClick={() => setRetry(n => n + 1)}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 font-semibold disabled:opacity-50">Actualizar</button>
        </div>
        {loading && <p role="status">Cargando estadísticas…</p>}
        {error && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-900">
          <p>{error}</p><button type="button" className="mt-3 underline" onClick={() => setRetry(n => n + 1)}>Reintentar</button>
        </div>}
        {data && <>
          <p className="text-sm text-slate-700">
            {date(data.period.start)} – {date(data.period.end)} · UTC. Hoy es un día parcial.<br />
            Comparado con {date(data.period.previous_start)} – {date(data.period.previous_end)}.
          </p>
          {Object.values(data.totals).every(n => n === 0) &&
            <p className="rounded-xl border border-sky-200 bg-sky-50 p-4">Todavía no hay actividad registrada en este período.</p>}
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(ANALYTICS_POLICY.metrics).map(([key, title]) => {
              const change = data.comparison[key];
              const delta = `${change.difference > 0 ? '+' : ''}${number.format(change.difference)}`;
              return <div key={key} className="rounded-xl border border-slate-200 bg-white p-4">
                <dt className="text-sm font-medium text-slate-600">{title}</dt>
                <dd className="mt-2 text-3xl font-bold text-[#005f90]">{number.format(data.totals[key])}</dd>
                <dd className="mt-2 text-sm text-slate-700">{delta}{change.percent === null
                  ? ' · sin base porcentual anterior'
                  : ` (${change.percent > 0 ? '+' : ''}${number.format(change.percent)}%) vs. período anterior`}</dd>
              </div>;
            })}
          </dl>
          <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-lg font-bold">Actividad diaria</h3>
            <label className="my-4 flex max-w-full flex-col gap-1 text-sm font-semibold">Métrica del gráfico
              <select value={metric} onChange={e => setMetric(e.target.value)}
                className="min-h-11 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900">
                {Object.entries(ANALYTICS_POLICY.metrics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <div aria-hidden="true">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data.daily} accessibilityLayer={false}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="day" tickFormatter={value => date(value)} minTickGap={35} />
                  <YAxis allowDecimals={false} width={45} />
                  <Tooltip labelFormatter={value => date(value)} />
                  <Bar dataKey={metric} name={ANALYTICS_POLICY.metrics[metric]} fill="#0077B6" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-4">
              <summary className="cursor-pointer py-2 font-semibold text-[#005f90]">Ver datos diarios del gráfico</summary>
              <table className="mt-3 w-full text-left text-sm">
                <caption className="pb-2 text-left">{ANALYTICS_POLICY.metrics[metric]} por día (UTC)</caption>
                <thead><tr><th scope="col" className="p-2">Fecha</th><th scope="col" className="p-2">Cantidad</th></tr></thead>
                <tbody>{data.daily.map(row => <tr key={row.day} className="border-t border-slate-200">
                  <th scope="row" className="p-2 font-normal">{date(row.day)}</th><td className="p-2">{number.format(row[metric])}</td>
                </tr>)}</tbody>
              </table>
            </details>
          </section>
          <div className="space-y-3 text-sm text-slate-700">
            <p>{ANALYTICS_POLICY.notice}</p>
            {data.period.breakdown_since && <p>Separación de fichas y productos disponible desde {date(data.period.breakdown_since)} (UTC); ese día puede ser parcial.</p>}
            <p>Pedidos entregados: pedidos creados en el período que actualmente figuran como entregados.
              El período anterior puede cambiar cuando se entregan pedidos pendientes.</p>
          </div>
        </>}
      </div>
    </section>
  </div>;
}
