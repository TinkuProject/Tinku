'use client';
import { useEffect, useState } from 'react';
import { useUser } from '@/context/UserContext';
const labels = {
  event_reminders: 'Eventos reservados: durante las 24 horas previas',
  pickup_reminders: 'Retiros: durante las 2 horas previas al vencimiento',
  subscription_reminders: 'Suscripción: durante los 3 días previos al final',
};
export default function ReminderPreferences() {
  const { apiFetch } = useUser();
  const [values, setValues] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [attempt,setAttempt]=useState(0);
  useEffect(() => {
    let active=true;
    apiFetch('/notifications/preferences').then(async r=>{
      if(!r.ok)throw Error('No se pudieron cargar las preferencias.');
      const body=await r.json();if(active)setValues(body);
    }).catch(e=>{if(active)setMessage(e.message);});
    return ()=>{active=false;};
  },[apiFetch,attempt]);
  async function save() {
    setBusy(true);setMessage('');
    try {
      const r=await apiFetch('/notifications/preferences',{method:'PUT',body:JSON.stringify(values)});
      if(!r.ok)throw Error('No se pudieron guardar las preferencias.');
      setMessage('Preferencias guardadas.');
    }catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  return <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-slate-900">
    <h2 className="text-lg font-bold">Recordatorios</h2>
    <p className="my-2 text-sm text-slate-600">Un aviso por fecha de actividad y hasta cinco en 24 horas. No modifica las notificaciones operativas de pagos y pedidos.</p>
    {!values && !message && <p>Cargando…</p>}
    {values && Object.entries(labels).map(([key,label])=><label key={key} className="my-3 flex items-center gap-3">
      <input type="checkbox" checked={values[key]} disabled={busy} onChange={e=>setValues({...values,[key]:e.target.checked})}/>{label}
    </label>)}
    {message && <p role="status">{message}</p>}
    {!values && message && <button onClick={()=>{setMessage('');setAttempt(n=>n+1);}}>Reintentar</button>}
    {values && <button onClick={save} disabled={busy} className="mt-3 rounded-lg bg-[#0077B6] px-4 py-2 font-semibold text-white disabled:opacity-50">{busy?'Guardando…':'Guardar preferencias'}</button>}
  </section>;
}
