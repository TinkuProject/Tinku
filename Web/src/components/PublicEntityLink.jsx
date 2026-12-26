import { PUBLIC_LINKS } from '@/generated/public-links';

export default function PublicEntityLink({ type, id, className = '' }) {
  if (!Object.hasOwn(PUBLIC_LINKS.entities, type) || !Number.isSafeInteger(Number(id)) || Number(id) <= 0) return null;
  return <a className={`inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-[#064e78] hover:bg-sky-50 ${className}`}
    href={`/${PUBLIC_LINKS.pathPrefix}/${type}/${id}`} target="_blank" rel="noopener noreferrer"
    onClick={event => event.stopPropagation()}>Compartir enlace y QR</a>;
}
