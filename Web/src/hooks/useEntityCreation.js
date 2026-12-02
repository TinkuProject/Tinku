import { useCallback, useRef } from 'react';
import { prepareUploadFiles } from '@/services/uploadPreparation';
import { apiFetch } from '@/services/apiClient';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export default function useEntityCreation() {
  const keys = useRef(new Map());
  const pending = useRef(null);
  return useCallback((endpoint, payload, files = [], details = {}) => {
    if (pending.current) return pending.current;
    const operation = async () => {
      const token = localStorage.getItem('token') || localStorage.getItem('accessToken') || localStorage.getItem('access_token');
      if (!token) throw new Error('No hay una sesión activa.');
      const data = { ...payload };
      delete data.id;
      delete data.created_at;
      delete data.updated_at;
      if (Object.keys(details).length) data.creation_details = details;
      const signature = JSON.stringify([endpoint, data,
        Array.from(files).map(file => [file.name, file.size, file.lastModified])]);
      if (!keys.current.has(signature)) keys.current.set(signature, crypto.randomUUID());
      const headers = { Authorization: `Bearer ${token}`, 'Idempotency-Key': keys.current.get(signature) };
      const prepared = await prepareUploadFiles(files);
      let body;
      if (prepared.length) {
        body = new FormData();
        body.append('data', JSON.stringify(data));
        prepared.forEach(file => body.append('files', file));
      } else {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(data);
      }
      const response = await apiFetch(`${API_URL}/${endpoint}`, { method: 'POST', headers, body });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 413) throw new Error('La carga supera el tamaño permitido. Reduce el tamaño o la cantidad de archivos.');
        const message = result?.error || result?.message || `HTTP ${response.status}`;
        if (message === 'Business already exists at this address') throw new Error('Ya existe un negocio con ese nombre y dirección.');
        if (message === 'Event already exists at this address and time') throw new Error('Ya existe un evento con ese nombre, lugar y horario.');
        if (message === 'Event already exists for this creator and start time') throw new Error('Ya existe un evento con ese nombre y horario.');
        throw new Error(result?.details?.[0]?.message || message);
      }
      return result;
    };
    pending.current = operation().finally(() => { pending.current = null; });
    return pending.current;
  }, []);
}
