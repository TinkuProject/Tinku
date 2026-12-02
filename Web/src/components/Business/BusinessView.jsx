// src/components/Business/BusinessView.jsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  FaTimes,
  FaGlobe,
  FaPhone,
  FaEnvelope,
  FaMapMarkerAlt,
  FaExternalLinkAlt,
  FaUser,
  FaInfoCircle,
  FaClock,
  FaBoxOpen,
  FaCoins,
  FaTag,
} from 'react-icons/fa';
import { getUser } from '@/services/usersService';
import BusinessService from '@/services/businessService';

const UI = {
  primary: '#0077B6',
  border: '#E2E8F0',
  chipActive: '#DCFCE7',
  chipInactive: '#FFE4E6',
  chipPending: '#FEF3C7',
};

const PLACEHOLDER = 'https://via.placeholder.com/1280x720?text=Sin+imagen';

function ensureHttp(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

function osmEmbedUrl(lat, lng, z = 14) {
  const bbox = [lng - 0.02, lat - 0.02, lng + 0.02, lat + 0.02].join('%2C');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lng}&zoom=${z}`;
}

function displayNameFrom(u) {
  if (!u) return '';

  const username = u.username || u.user_name || '';

  const full =
    [u.first_name, u.last_name].filter(Boolean).join(' ').trim() ||
    [u.firstname, u.lastname].filter(Boolean).join(' ').trim() ||
    u.full_name ||
    u.displayName ||
    u.name ||
    '';

  return (username || full || u.email || '').toString().trim();
}

function resolveOwner(biz) {
  const ownerObj =
    biz?.owner ||
    biz?.user ||
    biz?.created_by ||
    biz?.creator ||
    biz?.propietario ||
    null;

  const flatName =
    [biz?.owner_first_name, biz?.owner_last_name].filter(Boolean).join(' ').trim() ||
    [biz?.user_first_name, biz?.user_last_name].filter(Boolean).join(' ').trim() ||
    biz?.owner_name ||
    biz?.user_name ||
    biz?.ownerUsername ||
    '';

  const flatEmail =
    biz?.owner_email ||
    biz?.user_email ||
    biz?.email_owner ||
    '';

  const name = (displayNameFrom(ownerObj) || flatName || '').trim() || '—';
  const email = (ownerObj?.email || flatEmail || '').trim() || '—';

  return { name, email };
}

function ValidBadge({ validated }) {
  const ok =
    validated === true ||
    validated === 1 ||
    String(validated).toLowerCase() === 'true';

  return (
    <span
      className={`text-xs font-semibold px-2 py-1 rounded-full ${ok ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
        }`}
      title={ok ? 'Validado' : 'Pendiente de validación'}
    >
      {ok ? 'Validado' : 'Pendiente'}
    </span>
  );
}

function StatusBadge({ status }) {
  const value = String(status || '').toLowerCase();

  if (value === 'active') {
    return (
      <span
        className="text-xs font-semibold px-2 py-1 rounded-full"
        style={{ background: UI.chipActive, color: '#166534' }}
      >
        Activo
      </span>
    );
  }

  if (value === 'pending') {
    return (
      <span
        className="text-xs font-semibold px-2 py-1 rounded-full"
        style={{ background: UI.chipPending, color: '#92400E' }}
      >
        Pendiente
      </span>
    );
  }

  return (
    <span
      className="text-xs font-semibold px-2 py-1 rounded-full"
      style={{ background: UI.chipInactive, color: '#9F1239' }}
    >
      Inactivo
    </span>
  );
}

function getStatusLabel(status) {
  const value = String(status || '').toLowerCase();

  if (value === 'active') return 'Activo';
  if (value === 'pending') return 'Pendiente';
  if (value === 'inactive') return 'Inactivo';

  return '—';
}

function getBusinessTypeLabel(type) {
  const value = String(type || '').trim().toLowerCase();

  if (value === 'business') return 'Negocio';
  if (value === 'service') return 'Servicio';

  return 'No especificado';
}

function formatDate(value) {
  if (!value) return 'No registrado';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'No registrado';

  return date.toLocaleString('es-BO');
}

export default function BusinessView({ business, images = [], onClose }) {
  const gallery = images.length ? images : [PLACEHOLDER];
  const [current, setCurrent] = useState(0);

  const meta = useMemo(() => {
    const lat = Number(business?.location?.latitude ?? -17.3895);
    const lng = Number(business?.location?.longitude ?? -66.1568);

    const latitude = Number.isFinite(lat) ? lat : -17.3895;
    const longitude = Number.isFinite(lng) ? lng : -66.1568;

    const status = String(business?.status || '').toLowerCase();
    const statusLabel = getStatusLabel(status);

    const validated =
      business?.validated === true ||
      business?.validated === 1 ||
      String(business?.validated).toLowerCase() === 'true';

    return {
      lat: latitude,
      lng: longitude,
      status,
      statusLabel,
      validated,
    };
  }, [business]);

  const [ownerName, setOwnerName] = useState('—');
  const [ownerEmail, setOwnerEmail] = useState('—');
  const [products, setProducts] = useState([]);
  const [productMedia, setProductMedia] = useState({});
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');

  useEffect(() => {
    const businessId = Number(
      business?.id ?? business?._id ?? business?.business_id
    );

    if (!Number.isInteger(businessId) || businessId <= 0) {
      setProducts([]);
      setProductMedia({});
      setProductsError('No se pudo identificar el negocio.');
      setProductsLoading(false);
      return undefined;
    }

    const controller = new AbortController();

    setProductsLoading(true);
    setProductsError('');

    BusinessService.getDetail(businessId, { signal: controller.signal })
      .then((detail) => {
        setProducts(Array.isArray(detail?.products) ? detail.products : []);
        setProductMedia(
          detail?.product_media && typeof detail.product_media === 'object'
            ? detail.product_media
            : {}
        );
      })
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        console.error('No se pudieron cargar los productos del negocio', error);
        setProducts([]);
        setProductMedia({});
        setProductsError(
          error?.message || 'No se pudieron cargar los productos.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setProductsLoading(false);
      });

    return () => controller.abort();
  }, [business]);

  useEffect(() => {
    if (!business) return;

    const base = resolveOwner(business);

    setOwnerName(base.name || '—');
    setOwnerEmail(base.email || '—');

    const hasBase = base.name !== '—' || base.email !== '—';
    if (hasBase) return;

    const ownerId =
      business?.owner_id ??
      business?.user_id ??
      business?.created_by ??
      business?.user?.id ??
      business?.owner?.id ??
      business?.creator?.id ??
      null;

    if (!ownerId) return;

    let cancelled = false;

    (async () => {
      try {
        const u = await getUser(ownerId);

        if (cancelled || !u) return;

        const nameFromUser =
          displayNameFrom(u) ||
          [u.first_name, u.last_name].filter(Boolean).join(' ').trim() ||
          u.email ||
          '—';

        setOwnerName(nameFromUser || '—');
        setOwnerEmail(u.email || base.email || '—');
      } catch (e) {
        console.error('No se pudo cargar el propietario', e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [business]);

  const createdAt = business?.created_at || business?.createdAt || business?.created || '';
  const updatedAt = business?.updated_at || business?.updatedAt || '';
  const businessTypeLabel = getBusinessTypeLabel(business?.business_type);
  const rawCategoryName = business?.category?.name || business?.category_name;
  const categoryName =
    rawCategoryName && rawCategoryName !== '—'
      ? rawCategoryName
      : 'No especificada';

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      <div className="absolute inset-0 grid place-items-center p-6">
        <div
          className="w-full max-w-6xl bg-white rounded-xl shadow-2xl border overflow-hidden"
          style={{ borderColor: UI.border }}
        >
          <div
            className="px-6 py-4 flex items-center justify-between"
            style={{ borderBottom: `1px solid ${UI.border}`, background: '#F8FAFC' }}
          >
            <div className="min-w-0">
              <h2 className="text-2xl font-bold text-slate-900 truncate">
                {business?.name || 'Negocio'}
              </h2>

              <p className="text-sm text-[#0077B6] font-medium truncate">
                {categoryName} · {businessTypeLabel}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <StatusBadge status={meta.status} />
              <ValidBadge validated={meta.validated} />

              <button
                onClick={onClose}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full border text-slate-700 hover:bg-slate-50"
                title="Cerrar"
                aria-label="Cerrar"
              >
                <FaTimes />
              </button>
            </div>
          </div>

          <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 max-h-[75vh] overflow-y-auto">
            <div className="lg:col-span-2 space-y-4">
              <div
                className="rounded-lg overflow-hidden border"
                style={{ borderColor: UI.border }}
              >
                <img
                  src={gallery[current] || PLACEHOLDER}
                  alt={`img-${current}`}
                  className="w-full h-72 object-cover bg-slate-100"
                  onError={(e) => {
                    e.currentTarget.src = PLACEHOLDER;
                  }}
                />

                {gallery.length > 1 && (
                  <div className="p-3 grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 gap-2 bg-white">
                    {gallery.map((url, i) => (
                      <button
                        key={`${url}-${i}`}
                        className={`relative aspect-[4/3] rounded-md overflow-hidden border ${i === current ? 'ring-2 ring-[#0077B6]' : 'hover:opacity-90'
                          }`}
                        style={{ borderColor: UI.border }}
                        onClick={() => setCurrent(i)}
                        aria-label={`Ver imagen ${i + 1}`}
                      >
                        <img
                          src={url}
                          alt={`thumb-${i}`}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.src = PLACEHOLDER;
                          }}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div
                className="bg-white rounded-lg border p-4"
                style={{ borderColor: UI.border }}
              >
                <div className="flex items-center gap-2 mb-3 text-slate-800">
                  <FaInfoCircle />
                  <h3 className="font-semibold">Detalle</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-[15px]">
                  <Row label="Estado" value={meta.statusLabel} />

                  <Row
                    label="Validación"
                    value={meta.validated ? 'Validado' : 'Pendiente'}
                  />

                  <Row
                    label="Tipo de negocio"
                    value={businessTypeLabel}
                  />

                  <Row
                    label="Categoría"
                    value={categoryName}
                  />

                  <Row label="NIT" value={business?.nit || 'No registrado'} />

                  <Row
                    label="Email"
                    value={business?.email || 'No registrado'}
                    render={(v) =>
                      v && v !== 'No registrado' ? (
                        <a
                          href={`mailto:${v}`}
                          className="inline-flex items-center gap-2 text-slate-700 hover:underline"
                        >
                          <FaEnvelope /> {v}
                        </a>
                      ) : (
                        'No registrado'
                      )
                    }
                  />

                  <Row
                    label="Teléfono"
                    value={business?.phone || 'No registrado'}
                    render={(v) =>
                      v && v !== 'No registrado' ? (
                        <a
                          href={`tel:${v}`}
                          className="inline-flex items-center gap-2 text-slate-700 hover:underline"
                        >
                          <FaPhone /> {v}
                        </a>
                      ) : (
                        'No registrado'
                      )
                    }
                  />

                  <Row
                    label="Website"
                    value={business?.website || 'No registrado'}
                    render={(v) =>
                      v && v !== 'No registrado' ? (
                        <a
                          href={ensureHttp(v)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 text-[#0077B6] hover:underline"
                        >
                          <FaGlobe /> {v}{' '}
                          <FaExternalLinkAlt className="opacity-70" />
                        </a>
                      ) : (
                        'No registrado'
                      )
                    }
                  />

                  <Row
                    label="Dirección"
                    value={business?.address || '—'}
                    icon={<FaMapMarkerAlt className="text-[#0077B6]" />}
                  />

                  <Row
                    label="Coordenadas"
                    value={`${meta.lat.toFixed(5)}, ${meta.lng.toFixed(5)}`}
                  />

                  <Row
                    label="Propietario"
                    value={ownerName === '—' ? 'Sin propietario asignado' : ownerName}
                    icon={<FaUser className="text-slate-400" />}
                  />

                  <Row
                    label="Email propietario"
                    value={ownerEmail === '—' ? 'No registrado' : ownerEmail}
                    render={(v) =>
                      v && v !== 'No registrado' ? (
                        <a
                          href={`mailto:${v}`}
                          className="inline-flex items-center gap-2 text-slate-700 hover:underline"
                        >
                          <FaEnvelope /> {v}
                        </a>
                      ) : (
                        'No registrado'
                      )
                    }
                  />

                  <Row
                    label="Creado"
                    value={formatDate(createdAt)}
                    icon={<FaClock className="text-slate-400" />}
                  />

                  <Row
                    label="Actualizado"
                    value={formatDate(updatedAt)}
                    icon={<FaClock className="text-slate-400" />}
                  />
                </div>

                <div className="mt-4">
                  <p className="text-sm font-medium text-slate-700 mb-1">
                    Descripción
                  </p>
                  <p className="text-slate-700 whitespace-pre-line">
                    {business?.description || 'Sin descripción'}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div
                className="bg-white rounded-lg border overflow-hidden"
                style={{ borderColor: UI.border }}
              >
                <div
                  className="px-4 py-2 text-sm font-semibold text-slate-700 border-b"
                  style={{ borderColor: UI.border }}
                >
                  Ubicación
                </div>

                <div className="h-56">
                  <iframe
                    title="mapa"
                    className="w-full h-full"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    src={osmEmbedUrl(meta.lat, meta.lng)}
                  />
                </div>

                <div className="px-4 py-3 text-xs text-slate-600">
                  Lat: <b>{meta.lat.toFixed(5)}</b> · Lng:{' '}
                  <b>{meta.lng.toFixed(5)}</b>
                </div>
              </div>

              <div
                className="bg-white rounded-lg border overflow-hidden"
                style={{ borderColor: UI.border }}
              >
                <div
                  className="px-4 py-3 border-b"
                  style={{ borderColor: UI.border }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="flex items-center gap-2 font-semibold text-slate-800">
                      <FaBoxOpen className="text-[#0077B6]" />
                      Productos
                    </h3>
                    {!productsLoading && !productsError && (
                      <span className="rounded-full bg-sky-50 px-2 py-1 text-xs font-semibold text-[#0077B6]">
                        {products.length}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Productos registrados en este negocio
                  </p>
                </div>

                <div className="max-h-80 space-y-3 overflow-y-auto p-3 overscroll-contain">
                  {productsLoading ? (
                    Array.from({ length: 2 }).map((_, index) => (
                      <ProductSkeleton key={index} />
                    ))
                  ) : productsError ? (
                    <div className="rounded-lg bg-red-50 p-4 text-center text-sm text-red-700">
                      {productsError}
                    </div>
                  ) : products.length === 0 ? (
                    <div className="rounded-lg bg-slate-50 p-5 text-center">
                      <FaBoxOpen className="mx-auto mb-2 text-2xl text-slate-300" />
                      <p className="text-sm font-medium text-slate-600">
                        Este negocio todavía no tiene productos.
                      </p>
                    </div>
                  ) : (
                    products.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        media={
                          productMedia?.[product.id] ||
                          productMedia?.[String(product.id)] ||
                          []
                        }
                      />
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProductCard({ product, media = [] }) {
  const imageUrl = Array.isArray(media)
    ? media.find((item) => item?.is_primary)?.url || media[0]?.url
    : null;
  const status = String(product?.status || '').toLowerCase();
  const isActive = status === 'active';
  const price = Number(product?.price);
  const tinkuPrice = Number(product?.tinku_price);
  const stock = Number(product?.stock);

  return (
    <article className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex min-h-28">
        <div className="h-auto w-28 shrink-0 bg-slate-100">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={product?.name || 'Producto'}
              className="h-full w-full object-cover"
              onError={(event) => {
                event.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <div className="flex h-full min-h-28 items-center justify-center text-2xl text-slate-300">
              <FaBoxOpen />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 p-3">
          <div className="flex items-start justify-between gap-2">
            <h4 className="line-clamp-2 text-sm font-bold text-slate-900">
              {product?.name || 'Producto sin nombre'}
            </h4>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${isActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
              {isActive ? 'Activo' : 'Inactivo'}
            </span>
          </div>

          {product?.description && (
            <p className="mt-1 line-clamp-2 text-xs text-slate-500">
              {product.description}
            </p>
          )}

          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {Number.isFinite(price) && price > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                <FaTag className="text-[#0077B6]" /> Bs {price.toFixed(2)}
              </span>
            )}
            {Number.isFinite(tinkuPrice) && tinkuPrice > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                <FaCoins /> {tinkuPrice} Tinkus
              </span>
            )}
            <span className="text-slate-500">
              Stock: {Number.isFinite(stock) ? stock : 'No registrado'}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

function ProductSkeleton() {
  return (
    <div className="flex min-h-28 animate-pulse overflow-hidden rounded-lg border border-slate-200">
      <div className="w-28 shrink-0 bg-slate-200" />
      <div className="flex-1 space-y-2 p-3">
        <div className="h-4 w-3/4 rounded bg-slate-200" />
        <div className="h-3 w-full rounded bg-slate-100" />
        <div className="h-3 w-1/2 rounded bg-slate-100" />
      </div>
    </div>
  );
}

function Row({ label, value, icon, render }) {
  const content = render ? render(value) : value;

  return (
    <div className="grid grid-cols-[140px_1fr] items-start gap-3">
      <div className="text-slate-500 font-medium flex items-center gap-2">
        {icon} {label}
      </div>
      <div className="text-slate-800">{content || '—'}</div>
    </div>
  );
}
