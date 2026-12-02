'use client';

import { useEffect, useMemo, useState } from 'react';
import { useUser } from '../../context/UserContext';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** ---- Componente que sólo pinta el mapa cuando react-leaflet/leaflet están cargados en cliente ---- */
function MapSection({ mapCenter, initialMarker, setFormData }) {
  const [RL, setRL] = useState(null);       // { MapContainer, TileLayer, Marker, useMapEvents }
  const [L, setLeaflet] = useState(null);   // leaflet namespace
  const [markerUrl, setMarkerUrl] = useState('/images/marker.png'); // fallback

  useEffect(() => {
    let mounted = true;
    (async () => {
      // Importa CSS y librerías sólo en cliente
      await import('leaflet/dist/leaflet.css');
      const rlMod = await import('react-leaflet');
      const lMod = await import('leaflet');

      // Carga imagen del marker en runtime (evita import estático en SSR)
      try {
        const img = await import('../../../public/images/marker.png');
        const src = img?.default?.src || img?.src || '/images/marker.png';
        if (mounted) setMarkerUrl(src);
      } catch {
        // deja el fallback
      }

      if (!mounted) return;

      const Lns = lMod.default ?? lMod;

      // Fix de iconos por defecto
      try {
        delete Lns.Icon.Default.prototype._getIconUrl;
        Lns.Icon.Default.mergeOptions({
          iconUrl: 'https://unpkg.com/leaflet@1.9.3/dist/images/marker-icon.png',
          shadowUrl: 'https://unpkg.com/leaflet@1.9.3/dist/images/marker-shadow.png',
        });
      } catch {}

      setRL(rlMod);
      setLeaflet(Lns);
    })();

    return () => { mounted = false; };
  }, []);

  if (!RL || !L) {
    // skeleton mientras carga leaflet
    return <div className="h-64 rounded-lg bg-slate-100 border border-slate-200" />;
  }

  const { MapContainer, TileLayer, Marker, useMapEvents } = RL;

  function LocationMarker({ initialPosition }) {
    const [position, setPosition] = useState(initialPosition || null);

    const customMarker = useMemo(
      () => new L.Icon({ iconUrl: markerUrl, iconSize: [28, 28] }),
      [L, markerUrl]
    );

    useEffect(() => {
      if (initialPosition) setPosition(initialPosition);
    }, [initialPosition]);

    useMapEvents({
      async click(e) {
        const { lat, lng } = e.latlng;
        setPosition([lat, lng]);

        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
          );
          const data = await res.json();
          const address = data?.display_name || 'Dirección desconocida';

          setFormData((prev) => ({
            ...prev,
            address,
            location: { latitude: lat, longitude: lng },
          }));
        } catch {
          setFormData((prev) => ({
            ...prev,
            location: { latitude: lat, longitude: lng },
          }));
        }
      },
    });

    return position ? <Marker position={position} icon={customMarker} /> : null;
  }

  return (
    <div className="col-span-2 h-64 rounded-lg overflow-hidden border border-slate-200">
      <MapContainer center={mapCenter} zoom={13} style={{ height: '100%', width: '100%' }}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <LocationMarker initialPosition={initialMarker} />
      </MapContainer>
    </div>
  );
}

export default function EditUser({ onClose }) {
  const { user, updateUser, apiFetch } = useUser();
  const profile = user?.profile || user;

  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    username: '',
    email: '',
    phone: '',
    ci: '',
    address: '',
    location: null,
    photo: '',
  });
  const [preview, setPreview] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  // Cargar datos del usuario
  useEffect(() => {
    if (profile) {
      setFormData({
        first_name: profile.first_name || '',
        last_name: profile.last_name || '',
        username: profile.username || '',
        email: profile.email || user?.email || '',
        phone: profile.phone || '',
        ci: profile.ci || '',
        address: profile.address || '',
        location: profile.location || null,
        photo: '',
      });
    }
  }, [profile, user?.email]);

  useEffect(() => {
    let active = true;
    apiFetch('/users/me/profile-picture')
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (active) setPreview(data?.url || null);
      })
      .catch(() => {
        if (active) setPreview(null);
      });
    return () => { active = false; };
  }, [apiFetch]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Subir foto
  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setMessage(null);
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setMessage({ type: 'error', text: 'Selecciona una imagen JPG, PNG o WEBP.' });
      e.target.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setMessage({ type: 'error', text: 'La imagen no puede superar los 5 MB.' });
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);

      const res = await apiFetch('/users/me/profile-picture', {
        method: 'POST',
        body: fd,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || data?.error || 'Error al subir la imagen');

      const url = data?.url;
      if (!url) throw new Error('No se recibió URL de imagen');

      setPreview(url);
      setMessage({ type: 'success', text: 'Foto de perfil actualizada.' });
    } catch (err) {
      console.error('Error al subir la imagen:', err);
      setMessage({ type: 'error', text: err.message || 'Error al subir la imagen.' });
    } finally {
      setUploading(false);
    }
  };

  // Guardar
  const handleSave = async (e) => {
    e.preventDefault();
    if (!user?.id) return;

    setMessage(null);
    const firstName = formData.first_name.trim();
    const lastName = formData.last_name.trim();
    const phone = formData.phone.trim();
    const ci = formData.ci.trim();

    if (firstName.length > 100 || lastName.length > 100) {
      setMessage({ type: 'error', text: 'El nombre y el apellido admiten hasta 100 caracteres.' });
      return;
    }
    if (phone.length > 20 || (phone && !/^[+\d][\d\s-]*$/.test(phone))) {
      setMessage({ type: 'error', text: 'Ingresa un teléfono válido de hasta 20 caracteres.' });
      return;
    }
    if (ci.length > 20) {
      setMessage({ type: 'error', text: 'El C.I. admite hasta 20 caracteres.' });
      return;
    }

    setSaving(true);
    try {
      const result = await updateUser({
        first_name: firstName || null,
        last_name: lastName || null,
        phone: phone || null,
        ci: ci || null,
        address: formData.address.trim() || null,
        location: formData.location,
      });
      if (result?.success) {
        setMessage({ type: 'success', text: 'Perfil actualizado correctamente.' });
        onClose?.();
      } else {
        setMessage({ type: 'error', text: result?.message || 'No se pudo actualizar el perfil.' });
      }
    } catch (err) {
      console.error('Error al actualizar usuario:', err);
      setMessage({ type: 'error', text: 'Ocurrió un error al actualizar el perfil.' });
    } finally {
      setSaving(false);
    }
  };

  // Centro del mapa e initial marker
  const mapCenter = useMemo(() => {
    const location = profile?.location;
    if (Number.isFinite(location?.latitude) && Number.isFinite(location?.longitude)) {
      return [location.latitude, location.longitude];
    }
    return [-17.3895, -66.1568];
  }, [profile?.location]);

  const initialMarker = useMemo(() => {
    const location = profile?.location;
    return Number.isFinite(location?.latitude) && Number.isFinite(location?.longitude)
      ? [location.latitude, location.longitude]
      : null;
  }, [profile?.location]);

  if (!user?.id) {
    return (
      <p className="p-10 text-center text-gray-500 italic">
        Cargando usuario...
      </p>
    );
  }

  return (
    <div className="p-6 bg-white rounded-2xl shadow-sm max-w-3xl mx-auto mt-6 border border-slate-200">
      <h1 className="text-3xl font-semibold text-[#0077B6] mb-6 text-center">
        Editar Perfil
      </h1>

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Nombres */}
        <input
          type="text"
          name="first_name"
          value={formData.first_name}
          onChange={handleChange}
          placeholder="Nombre"
          className="bg-white border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#0077B6]/20 focus:border-[#0077B6] text-slate-800"
        />
        <input
          type="text"
          name="last_name"
          value={formData.last_name}
          onChange={handleChange}
          placeholder="Apellido"
          className="bg-white border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#0077B6]/20 focus:border-[#0077B6] text-slate-800"
        />

        {/* Email y teléfono */}
        <input
          type="email"
          name="email"
          value={formData.email}
          readOnly
          placeholder="Correo electrónico"
          className="bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-slate-600 cursor-not-allowed"
          title="El cambio de correo requiere un proceso de verificación"
        />
        <input
          type="text"
          name="phone"
          value={formData.phone}
          onChange={handleChange}
          placeholder="Teléfono"
          className="bg-white border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#0077B6]/20 focus:border-[#0077B6] text-slate-800"
        />

        {/* CI */}
        <input
          type="text"
          name="ci"
          value={formData.ci}
          onChange={handleChange}
          placeholder="C.I."
          className="bg-white border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#0077B6]/20 focus:border-[#0077B6] text-slate-800"
        />

        {/* Username + Dirección (readOnly) */}
        <input
          type="text"
          name="username"
          value={formData.username}
          readOnly
          className="px-3 py-2 border border-slate-200 rounded-lg bg-gray-100 cursor-not-allowed col-span-2 text-slate-700"
        />
        <input
          type="text"
          name="address"
          value={formData.address}
          readOnly
          className="px-3 py-2 border border-slate-200 rounded-lg bg-gray-100 cursor-not-allowed col-span-2 text-slate-700"
        />
        <p className="col-span-2 -mt-2 text-xs text-slate-500">
          Haz clic en el mapa para actualizar tu dirección y ubicación.
        </p>

        {/* Mapa: ahora client-only y sin SSR */}
        <MapSection
          mapCenter={mapCenter}
          initialMarker={initialMarker}
          setFormData={setFormData}
        />

        {/* Foto de perfil */}
        <div className="col-span-2">
          <label className="block text-[#0077B6] font-semibold mb-2">Foto de perfil</label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="px-3 py-2 border border-slate-200 rounded-lg w-full bg-white text-slate-800 disabled:opacity-60 disabled:pointer-events-none"
            disabled={uploading || saving}
          />
          <p className="mt-1 text-xs text-slate-500">JPG, PNG o WEBP — máximo 5 MB.</p>
          {preview && (
            <div className="mt-3 flex justify-center">
              <img
                src={preview}
                alt="Preview"
                className="w-32 h-32 rounded-full object-cover border-2 border-[#0077B6]/50 shadow-sm"
              />
            </div>
          )}
        </div>

        {message && (
          <div
            role="status"
            className={`col-span-2 rounded-lg border px-4 py-3 text-sm ${
              message.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Botones */}
        <div className="col-span-2 flex gap-4 mt-4">
          <button
            type="submit"
            disabled={uploading || saving}
            className="flex-1 bg-[#0077B6] text-white py-2 rounded-lg hover:bg-[#005F92] transition disabled:opacity-60 disabled:pointer-events-none"
          >
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose?.();
            }}
            disabled={saving}
            className="flex-1 bg-gray-400 text-white py-2 rounded-lg hover:bg-gray-500 transition disabled:opacity-60 disabled:pointer-events-none"
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}
