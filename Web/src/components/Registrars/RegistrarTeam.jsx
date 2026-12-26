'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useUser } from '@/context/UserContext';
import Loader from '@/components/Loader';
import { ACCESS_POLICY } from '@/generated/access-policy';
import { registrarRequest } from '@/services/registrarsService';

const inputClass='w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900';
const buttonClass='rounded-lg bg-[#064e78] px-4 py-3 font-semibold text-white disabled:opacity-50';
export default function RegistrarTeam() {
  const {user}=useUser();
  return <Team key={user?.id} master={user?.role==='master'} />;
}
function Team({master}) {
  const [members,setMembers]=useState([]),[managers,setManagers]=useState([]);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false),[draft,setDraft]=useState(null);
  const saving=useRef(false);
  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try {
      const [team,leaders]=await Promise.all([registrarRequest('/registrars'),master?registrarRequest('/registrars/managers'):Promise.resolve([])]);
      setMembers(team);setManagers(leaders);
    } catch(e) {setMembers([]);setError(e.message);} finally {setLoading(false);}
  },[master]);
  useEffect(()=>{load();},[load]);
  async function save(event) {
    event.preventDefault();if(saving.current)return;saving.current=true;setBusy(true);setError('');setNotice('');
    try {
      const payload=draft.id ? {capabilities:draft.capabilities,status:draft.status,...(master?{manager_id:draft.manager_id}:{})}
        : {username:draft.username,email:draft.email,password:draft.password,capabilities:draft.capabilities,
          ...(master&&draft.manager_id?{manager_id:draft.manager_id}:{})};
      await registrarRequest(`/registrars${draft.id?`/${draft.id}`:''}`,{method:draft.id?'PATCH':'POST',body:payload});
      setDraft(null);setNotice('Equipo actualizado. Los permisos se aplican en la siguiente petición.');await load();
    } catch(e) {setError(e.message);} finally {saving.current=false;setBusy(false);}
  }
  return <section className="space-y-5 text-slate-900">
    <h1 className="text-2xl font-bold">Equipo de registradores</h1>
    <p>Creá cuentas de captación y elegí sus capacidades. Las fichas requieren revisión antes de publicarse.</p>
    <div className="flex flex-wrap gap-3"><button className={buttonClass} disabled={busy} onClick={()=>setDraft({username:'',email:'',password:'',manager_id:'',capabilities:[...ACCESS_POLICY.defaults],status:'active'})}>Nuevo registrador</button>
      <button className={buttonClass} disabled={busy||loading} onClick={load}>Actualizar</button></div>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {notice&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">{notice}</p>}
    {loading?<Loader overlay={false} text="Cargando equipo…" />:!members.length?<p>No hay registradores en tu equipo.</p>:<ul className="grid gap-3 sm:grid-cols-2">
      {members.map(member=><li key={member.id} className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="break-words font-bold">{member.username}</h2><p className="break-all">{member.email}</p>
        <p>{member.status==='active'?'Activo':'Suspendido'} · {member.assigned_count} fichas asignadas</p>
        <button className={`${buttonClass} mt-3`} disabled={busy} onClick={()=>setDraft({...member})}>Gestionar acceso</button>
      </li>)}</ul>}
    {draft&&<form onSubmit={save} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-xl font-bold">{draft.id?'Gestionar registrador':'Crear registrador'}</h2>
      {!draft.id&&<div className="grid gap-4 sm:grid-cols-2">
        <label>Nombre de usuario<input required minLength={3} maxLength={20} pattern="[a-zA-Z0-9_]+" className={inputClass} value={draft.username} autoComplete="off" onChange={e=>setDraft({...draft,username:e.target.value})}/></label>
        <label>Email<input required type="email" className={inputClass} value={draft.email} onChange={e=>setDraft({...draft,email:e.target.value})}/></label>
        <label>Contraseña inicial<input required type="password" minLength={8} autoComplete="new-password" className={inputClass} value={draft.password} onChange={e=>setDraft({...draft,password:e.target.value})}/><small>Mínimo 8 caracteres, una mayúscula y un número. Recomendá cambiarla después del primer ingreso.</small></label>
      </div>}
      {master&&<label className="block">Responsable<select className={inputClass} value={draft.manager_id} onChange={e=>setDraft({...draft,manager_id:e.target.value})} required={!!draft.id}>
        {!draft.id&&<option value="">Mi equipo</option>}{managers.map(manager=><option key={manager.id} value={manager.id}>{manager.username} · {manager.email}</option>)}</select></label>}
      <fieldset className="space-y-2"><legend className="font-semibold">Capacidades de captación</legend>
        {Object.entries(ACCESS_POLICY.capabilities).map(([code,label])=><label className="flex items-center gap-3" key={code}>
          <input type="checkbox" disabled={ACCESS_POLICY.required.includes(code)||busy} checked={draft.capabilities.includes(code)} onChange={e=>setDraft({...draft,capabilities:e.target.checked?[...draft.capabilities,code]:draft.capabilities.filter(item=>item!==code)})}/>{label}{ACCESS_POLICY.required.includes(code)&&' (base)'}</label>)}
      </fieldset>
      {draft.id&&<label className="block">Estado<select className={inputClass} value={draft.status==='active'?'active':'suspended'} onChange={e=>setDraft({...draft,status:e.target.value})}><option value="active">Activo</option><option value="suspended">Suspendido</option></select></label>}
      <div className="flex flex-wrap gap-3"><button className={buttonClass} disabled={busy}>{busy?'Guardando…':'Guardar acceso'}</button><button type="button" className="rounded-lg border border-slate-400 p-3" disabled={busy} onClick={()=>setDraft(null)}>Cancelar</button></div>
    </form>}
  </section>;
}
