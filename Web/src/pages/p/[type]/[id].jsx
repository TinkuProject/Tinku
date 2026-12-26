import Head from 'next/head';
import Link from 'next/link';
import { useState } from 'react';
import { PUBLIC_LINKS } from '@/generated/public-links';
import Loader from '@/components/Loader';

export default function PublicProfile({ profile, qr, unavailable = false }) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  if (!profile) return <main className="mx-auto max-w-2xl space-y-5 px-6 py-20 text-slate-900">
    <Head><title>Ficha no disponible | Tinku</title><meta name="robots" content="noindex" /></Head>
    <h1 className="text-3xl font-bold">No pudimos abrir esta ficha</h1>
    <p>{unavailable ? 'El servicio no está disponible temporalmente. Volvé a intentarlo.' : 'El contenido ya no está disponible públicamente.'}</p>
    <button className="rounded-lg border p-3" onClick={() => window.location.reload()}>Reintentar</button>
    <Link className="block underline" href="/">Ir al inicio de Tinku</Link>
  </main>;
  const { data, images, title, description, address, url, type, id } = profile;
  const deepLink = `${PUBLIC_LINKS.scheme}://${PUBLIC_LINKS.pathPrefix}/${type}/${id}`;
  async function share() {
    if (busy) return;
    setBusy(true); setFeedback('');
    try {
      if (navigator.share) await navigator.share({ title, text: title, url });
      else { await navigator.clipboard.writeText(url); setFeedback('Enlace copiado.'); }
    } catch (error) {
      if (error.name !== 'AbortError') setFeedback('No se pudo compartir. Podés copiar el enlace que aparece debajo.');
    } finally { setBusy(false); }
  }
  return <>
    <Head>
      <title>{title} | Tinku</title>
      <meta name="description" content={description.slice(0, 160) || `Conocé ${title} en Tinku.`} />
      <link rel="canonical" href={url} />
      <meta property="og:title" content={`${title} | Tinku`} />
      <meta property="og:description" content={description.slice(0, 240)} />
      <meta property="og:type" content="website" /><meta property="og:url" content={url} />
      {images[0] && <meta property="og:image" content={images[0]} />}
      <meta name="twitter:card" content="summary_large_image" />
    </Head>
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b bg-white px-6 py-5"><Link href="/" className="text-2xl font-black text-[#064e78]">TINKU</Link></header>
      <main className="mx-auto grid max-w-5xl gap-8 px-5 py-8 md:grid-cols-[1fr_300px]">
        <article className="min-w-0 space-y-5 rounded-2xl bg-white p-5 shadow-sm">
          {images[0] && <img src={images[0]} alt={title} className="max-h-96 w-full rounded-xl object-cover" />}
          <p className="font-semibold text-[#064e78]">{PUBLIC_LINKS.entities[type]}</p>
          <h1 className="break-words text-3xl font-bold">{title}</h1>
          {type === 'product' && <p className="font-semibold">{data.business_name}</p>}
          {description && <p className="whitespace-pre-line break-words leading-relaxed">{description}</p>}
          {address && <p><strong>Dirección: </strong>{address}</p>}
          {type === 'event' && <p>Del {new Date(data.start_date).toLocaleString('es-BO', { timeZone: 'America/La_Paz' })} al {new Date(data.end_date).toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}</p>}
          {type === 'product' && data.display_unit_tinku_price != null && <p className="text-xl font-bold">{data.display_unit_tinku_price} Tinkus</p>}
          {images.length > 1 && <div className="grid grid-cols-2 gap-3">{images.slice(1).map((src, index) => <img key={`${src}-${index}`} src={src} alt={`${title}, imagen ${index + 2}`} loading="lazy" className="h-40 w-full rounded-lg object-cover" />)}</div>}
        </article>
        <aside className="space-y-5 self-start rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="text-xl font-bold">Ver en Tinku</h2>
          <p>Explorá la ficha en la app. Para comprar o realizar otras acciones necesitás iniciar sesión.</p>
          <a className="block rounded-xl bg-[#064e78] p-3 text-center font-semibold text-white" href={deepLink}>Abrir en la app</a>
          <a className="block rounded-xl border border-[#064e78] p-3 text-center font-semibold text-[#064e78]" href={PUBLIC_LINKS.apkLatestPath}>Descargar Tinku para Android</a>
          <p className="text-sm">Si no se abre la app, instalá la última versión. Podés seguir viendo esta ficha aquí.</p>
          <img src={qr} alt={`QR del enlace público de ${title}`} className="mx-auto w-56 max-w-full" />
          <a href={qr} download={`tinku-${type}-${id}.png`} className="block text-center font-semibold underline">Descargar QR</a>
          <button className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border p-3 font-semibold" onClick={share} disabled={busy}>
            {busy && <Loader overlay={false} compact />}Compartir enlace
          </button>
          <label className="block text-sm font-semibold">Enlace público<input readOnly value={url} onFocus={event => event.target.select()} className="mt-2 w-full rounded-lg border p-2 font-normal" /></label>
          {feedback && <p role="status">{feedback}</p>}
        </aside>
      </main>
    </div>
  </>;
}

export async function getServerSideProps({ params, res }) {
  res.setHeader('Cache-Control', 'private, no-store');
  const { type, id } = params;
  if (!Object.hasOwn(PUBLIC_LINKS.entities, type) || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) return { notFound: true };
  try {
    const apiOrigin = (process.env.NEXT_PUBLIC_API_URL || PUBLIC_LINKS.apiOrigin).replace(/\/$/, '');
    const response = await fetch(`${apiOrigin}/public-links/${type}/${id}`, {
      headers: { Accept: 'application/json' }, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(12000),
    });
    if (response.status === 404) { res.statusCode = 404; return { props: { profile: null, qr: null } }; }
    if (!response.ok) throw new Error('Unavailable');
    const profile = await response.json();
    const QRCode = (await import('qrcode')).default;
    const qr = await QRCode.toDataURL(profile.url, { width: 768, margin: 4, errorCorrectionLevel: 'M' });
    return { props: { profile, qr } };
  } catch {
    res.statusCode = 503;
    return { props: { profile: null, qr: null, unavailable: true } };
  }
}
