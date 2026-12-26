import { apiFetch } from '@/services/apiClient';
import { prepareUploadFiles } from '@/services/uploadPreparation';

export async function registrarRequest(path, { method='GET', body, signal }={}) {
  const response=await apiFetch(path,{method,signal,cache:'no-store',
    headers:body instanceof FormData ? {} : {'Content-Type':'application/json'},
    body:body instanceof FormData ? body : body===undefined ? undefined : JSON.stringify(body)});
  const data=await response.json();
  if (!response.ok) throw new Error(data.details?.map(item=>item.message).join(', ') || data.error || 'No se pudo completar la operación');
  return data;
}

// The component owns this object across retries; preparing images must not change the key.
export async function saveRegistration(id, payload, files, attempts) {
  const signature=JSON.stringify({id,payload,files:files.map(file=>[file.name,file.size,file.lastModified])});
  if (!attempts.has(signature)) attempts.set(signature,crypto.randomUUID());
  const prepared=await prepareUploadFiles(files,{context:'registration_photo'});
  const form=new FormData();
  form.set('data',JSON.stringify(payload));
  prepared.forEach(file=>form.append('files',file));
  const response=await apiFetch(`/business-registrations${id ? `/${id}` : ''}`,{
    method:id?'PUT':'POST',headers:{'Idempotency-Key':attempts.get(signature)},body:form,
  });
  const data=await response.json();
  if (!response.ok) throw new Error(data.details?.map(item=>`${item.field}: ${item.message}`).join(', ') || data.error || 'No se pudo guardar la ficha');
  return data;
}

export async function uploadRegistrationEvidence(id,file) {
  const [prepared]=await prepareUploadFiles([file],{context:'registration_evidence'});
  const form=new FormData();form.set('file',prepared);
  return registrarRequest(`/business-registrations/${id}/evidence`,{method:'POST',body:form});
}
