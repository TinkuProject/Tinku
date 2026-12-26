'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useUser } from '@/context/UserContext';
import PublicEntityLink from '@/components/PublicEntityLink';
import Loader from '@/components/Loader';
import BusinessForm from '@/components/Business/FormBussines';
import { BUSINESS_FIELDS, businessInputFromForm } from '@/generated/business-contract';
import { ACCESS_POLICY } from '@/generated/access-policy';
import { registrarRequest, saveRegistration, uploadRegistrationEvidence } from '@/services/registrarsService';

const button='rounded-lg bg-[#064e78] px-4 py-3 font-semibold text-white disabled:opacity-50';
const input='w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900';
const days={monday:'Lunes',tuesday:'Martes',wednesday:'Miércoles',thursday:'Jueves',friday:'Viernes',saturday:'Sábado',sunday:'Domingo'};
export default function BusinessRegistrations() {
  const {user}=useUser();return <Workspace key={user?.id} />;
}
function Workspace() {
  const [access,setAccess]=useState(null),[rows,setRows]=useState([]),[cursor,setCursor]=useState(null);
  const [detail,setDetail]=useState(null),[creating,setCreating]=useState(false);
  const [error,setError]=useState(''),[loading,setLoading]=useState(true),[team,setTeam]=useState([]);
  const sequence=useRef(0);
  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try {
      const permissions=await registrarRequest('/registrars/me');
      const [page,members]=await Promise.all([registrarRequest('/business-registrations'),permissions.role==='registrar'?Promise.resolve([]):registrarRequest('/registrars')]);
      setAccess(permissions);setRows(page.items);setCursor(page.next_cursor);setTeam(members);
    } catch(e){setAccess(null);setRows([]);setDetail(null);setError(e.message);}finally{setLoading(false);}
  },[]);
  useEffect(()=>{load();},[load]);
  async function open(id) {
    const request=++sequence.current;setError('');setDetail(null);setCreating(false);
    try{const row=await registrarRequest(`/business-registrations/${id}`);if(sequence.current===request)setDetail(row);}catch(e){if(sequence.current===request)setError(e.message);}
  }
  async function more(){try{const page=await registrarRequest(`/business-registrations?before=${cursor}`);setRows(previous=>[...previous,...page.items.filter(row=>!previous.some(item=>item.id===row.id))]);setCursor(page.next_cursor);}catch(e){setError(e.message);}}
  async function refresh(id){setCreating(false);await load();if(id)await open(id);}
  return <section className="space-y-5 text-slate-900">
    <h1 className="text-2xl font-bold">Fichas de captación</h1>
    <p>Guardá la información, adjuntá la constancia si corresponde y enviá la ficha a revisión. La publicación requiere aprobación.</p>
    <div className="flex flex-wrap gap-3">
      {access?.role==='registrar'&&access.capabilities.includes('registration.create')&&<button className={button} onClick={()=>{sequence.current++;setDetail(null);setCreating(true);}}>Nueva ficha</button>}
      <button className={button} disabled={loading} onClick={()=>{sequence.current++;setDetail(null);setCreating(false);load();}}>Actualizar</button>
    </div>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {loading?<Loader overlay={false} text="Cargando fichas…" />:!rows.length?<p>No hay fichas asignadas.</p>:<ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rows.map(row=><li key={row.id}>
      <button className="h-full w-full rounded-xl border border-slate-300 bg-white p-4 text-left focus:ring-2" onClick={()=>open(row.id)}>
        <strong className="break-words">{row.data.name}</strong><p>{ACCESS_POLICY.statuses[row.status]}</p><p className="text-sm">{row.assigned_name} · {row.data.address}</p>
      </button></li>)}</ul>}
    {cursor&&<button className={button} onClick={more}>Ver más fichas</button>}
    {access&&(creating||detail)&&<RegistrationPanel key={detail?`${detail.id}:${detail.version}`:'new'} row={detail} access={access} team={team} onSaved={refresh} onClose={()=>{sequence.current++;setDetail(null);setCreating(false);}}/>}
  </section>;
}
function RegistrationPanel({row,access,team,onSaved,onClose}) {
  const worker=access.role==='registrar';
  const editable=worker&&row?.status!=='submitted'&&access.capabilities.includes(row?'registration.edit_assigned':'registration.create');
  const [form,setForm]=useState(row?.data??{business_type:'business',category_id:'',name:'',nit:'',description:'',phone:'',email:'',website:'',address:'',location:{latitude:-17.3895,longitude:-66.1568}});
  const [hours,setHours]=useState(row?.details.hours??[]),[socials,setSocials]=useState(row?.details.socials??[]);
  const [photos,setPhotos]=useState(row?.photos??[]),[files,setFiles]=useState([]),[categories,setCategories]=useState([]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[comment,setComment]=useState(''),[assignee,setAssignee]=useState(row?.assigned_to??'');
  const gate=useRef(false),attempts=useRef(new Map());
  const initial=useRef(JSON.stringify({form,hours,socials,photos}));
  const dirty=files.length>0||JSON.stringify({form,hours,socials,photos})!==initial.current;
  useEffect(()=>{let current=true;registrarRequest('/categories').then(data=>{if(current)setCategories(data.filter(c=>c.entity_type==='business'&&c.status==='active').map(c=>({value:c.id,label:c.name,businessType:c.business_type})));}).catch(e=>{if(current)setError(e.message);});return()=>{current=false;};},[]);
  async function action(work) {
    if(gate.current)return;gate.current=true;setBusy(true);setError('');
    try{await work();}catch(e){setError(e.message);}finally{gate.current=false;setBusy(false);}
  }
  async function save(event){event.preventDefault();await action(async()=>{
    const data=businessInputFromForm(form);
    const draft={data,details:{hours,socials},keep_photo_ids:photos.map(p=>p.id),...(row?{version:row.version}:{})};
    const saved=await saveRegistration(row?.id,draft,files,attempts.current);await onSaved(saved.id);
  });}
  async function command(path,body){await action(async()=>{await registrarRequest(`/business-registrations/${row.id}/${path}`,{method:path==='assignment'?'PATCH':'POST',body});await onSaved(row.id);});}
  return <article className="space-y-5 rounded-xl border border-slate-300 bg-white p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{row?row.data.name:'Nueva ficha'}{row&&` · ${ACCESS_POLICY.statuses[row.status]}`}</h2><button className="rounded-lg border border-slate-300 p-3" disabled={busy} onClick={onClose}>Cerrar ficha</button></div>
    <p>La carga de captación no debita al registrador ni lo convierte en dueño del negocio.</p>
    {row?.review_comment&&<p className="rounded-lg bg-amber-50 p-3 text-amber-950">Última revisión: {row.review_comment}</p>}
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {editable?<>
      <fieldset disabled={busy} className="min-w-0"><BusinessForm formId="registration-edit-form" formData={form} categoryOptions={categories} files={files} onFilesChange={setFiles} onChange={e=>{const {name,value}=e.target;setForm(previous=>({...previous,[name]:value,...(name==='business_type'?{category_id:''}:{})}));}} onSubmit={save}/></fieldset>
      <label className="block">Dirección<input className={input} value={form.address} maxLength={250} onChange={e=>setForm({...form,address:e.target.value})} disabled={busy}/></label>
      <DetailsEditor hours={hours} setHours={setHours} socials={socials} setSocials={setSocials} busy={busy}/>
      <div className="flex flex-wrap gap-3">{photos.map(photo=><label key={photo.id} className="space-y-2"><img className="h-28 w-36 rounded object-cover" src={photo.url} alt="Foto de la ficha"/><button disabled={busy} className="rounded border border-slate-400 p-2" onClick={()=>setPhotos(photos.filter(p=>p.id!==photo.id))}>Quitar foto</button></label>)}</div>
      <button type="submit" form="registration-edit-form" className={button} disabled={busy}>Guardar borrador</button>
    </>:<>
      <dl className="grid gap-3 sm:grid-cols-2">{Object.entries(row.data).filter(([key])=>key!=='location'&&key!=='category_id').map(([key,value])=><div key={key}><dt className="text-sm font-semibold">{BUSINESS_FIELDS[key]?.title||'Información'}</dt><dd className="break-words">{key==='business_type'?(value==='service'?'Servicio':'Negocio'):value||'—'}</dd></div>)}</dl>
      <p>Ubicación: {row.data.location.latitude}, {row.data.location.longitude}</p>
      <p>Categoría: {categories.find(category=>category.value===row.data.category_id)?.label||'No disponible'}</p>
      <a className="inline-block rounded-lg border border-slate-400 p-3" href={`https://www.google.com/maps/search/?api=1&query=${row.data.location.latitude},${row.data.location.longitude}`} target="_blank" rel="noopener noreferrer">Ver ubicación en el mapa</a>
      <h3 className="font-bold">Horarios</h3><ul>{row.details.hours.map((hour,i)=><li key={i}>{days[hour.week_day]}: {hour.start_time}–{hour.end_time}</li>)}</ul>
      <h3 className="font-bold">Redes sociales</h3><ul>{row.details.socials.map((social,i)=><li key={i}>{social.platform}: {social.url}</li>)}</ul>
      <div className="flex flex-wrap gap-3">{row.photos.map(photo=><img key={photo.id} className="h-32 w-44 rounded object-cover" src={photo.url} alt="Foto del negocio"/>)}</div>
    </>}
    {row?.status==='approved'&&row.business_id&&<PublicEntityLink type="business" id={row.business_id} />}
    {row&&<>
      <h3 className="font-bold">Documentación privada (opcional)</h3>
      <ul className="space-y-2">{row.evidence.map(asset=><li key={asset.id}><button disabled={busy} className="rounded border border-slate-400 p-3" onClick={()=>action(async()=>{
        const tab=window.open('about:blank','_blank');
        if(tab)tab.opener=null;
        try{const result=await registrarRequest(`/business-registrations/${row.id}/evidence/${asset.id}`);if(tab)tab.location.href=result.url;else throw new Error('Permití abrir documentos en una nueva pestaña.');}catch(e){tab?.close();throw e;}
      })}>Ver documento · {new Date(asset.created_at).toLocaleDateString('es')}</button></li>)}</ul>
      {dirty&&row&&<p role="status">Guardá los cambios antes de adjuntar documentación o enviar a revisión.</p>}
      {row.status!=='submitted'&&(!worker||access.capabilities.includes('registration.attach_evidence'))&&<label className="block">Adjuntar imagen o PDF<input className={input} disabled={busy||dirty} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)action(async()=>{await uploadRegistrationEvidence(row.id,file);await onSaved(row.id);});}}/></label>}
      {worker&&['draft','rejected'].includes(row.status)&&access.capabilities.includes('registration.submit')&&<button disabled={busy||dirty} className={button} onClick={()=>command('submit',{version:row.version})}>Enviar a revisión</button>}
      {!worker&&row.status==='submitted'&&<div className="space-y-3"><label className="block">Comentario de revisión<textarea required maxLength={500} className={input} value={comment} disabled={busy} onChange={e=>setComment(e.target.value)}/></label><div className="flex flex-wrap gap-3">
        <button className={button} disabled={busy||!comment.trim()} onClick={()=>command('review',{version:row.version,approved:true,comment:comment.trim()})}>Aprobar y publicar</button>
        <button className="rounded-lg bg-amber-100 p-3 text-amber-950" disabled={busy||!comment.trim()} onClick={()=>command('review',{version:row.version,approved:false,comment:comment.trim()})}>Devolver para corregir</button></div></div>}
      {!worker&&row.business_id&&<button className="rounded-lg border border-slate-400 p-3" disabled={busy} onClick={()=>{
        if(window.confirm('Se reemplazará el borrador por la ficha publicada actual. El negocio publicado no cambia. ¿Continuar?'))command('sync-published',{version:row.version});
      }}>Recuperar ficha publicada como borrador</button>}
      {!worker&&<div className="flex flex-wrap items-end gap-3"><label>Responsable de carga<select className={input} value={assignee} onChange={e=>setAssignee(e.target.value)} disabled={busy}>{team.filter(member=>member.status==='active').map(member=><option key={member.id} value={member.id}>{member.username}</option>)}</select></label>
        <button className={button} disabled={busy||!assignee||assignee===row.assigned_to} onClick={()=>command('assignment',{version:row.version,assigned_to:assignee})}>Reasignar ficha</button></div>}
    </>}
  </article>;
}
function DetailsEditor({hours,setHours,socials,setSocials,busy}) {
  return <fieldset disabled={busy} className="space-y-3"><legend className="font-bold">Horarios y redes sociales</legend>
    {hours.map((hour,index)=><div key={index} className="flex flex-wrap gap-2"><label>Día<select className={input} value={hour.week_day} onChange={e=>setHours(hours.map((item,i)=>i===index?{...item,week_day:e.target.value}:item))}>{Object.entries(days).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      {['start_time','end_time'].map((key,i)=><label key={key}>{i?'Cierre':'Apertura'}<input className={input} type="time" value={hour[key].slice(0,5)} onChange={e=>setHours(hours.map((item,n)=>n===index?{...item,[key]:`${e.target.value}:00`}:item))}/></label>)}
      <button type="button" className="rounded border border-slate-400 p-2" onClick={()=>setHours(hours.filter((_,i)=>i!==index))}>Quitar horario</button></div>)}
    <button type="button" className="rounded border border-slate-400 p-3" disabled={hours.length>=21} onClick={()=>setHours([...hours,{week_day:'monday',start_time:'08:00:00',end_time:'18:00:00'}])}>Agregar horario</button>
    {socials.map((social,index)=><div key={index} className="flex flex-wrap gap-2"><label>Red<input className={input} maxLength={100} value={social.platform} onChange={e=>setSocials(socials.map((item,i)=>i===index?{...item,platform:e.target.value}:item))}/></label>
      <label>Enlace<input className={input} type="url" value={social.url} onChange={e=>setSocials(socials.map((item,i)=>i===index?{...item,url:e.target.value}:item))}/></label><button type="button" className="rounded border border-slate-400 p-2" onClick={()=>setSocials(socials.filter((_,i)=>i!==index))}>Quitar red</button></div>)}
    <button type="button" className="rounded border border-slate-400 p-3" disabled={socials.length>=10} onClick={()=>setSocials([...socials,{platform:'facebook',url:''}])}>Agregar red social</button>
  </fieldset>;
}
