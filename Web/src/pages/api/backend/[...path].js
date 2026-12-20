// Browser refresh credentials are confined to this same-origin endpoint.
export const config = { api: { bodyParser: { sizeLimit: '32kb' } } };
const cookieName = 'tinku_refresh';
function setCookie(res, token) {
  if (token && !/^[A-Za-z0-9_.-]+$/.test(token)) throw new Error('Invalid refresh token');
  res.setHeader('Set-Cookie', `${cookieName}=${token || ''}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${token ? 30 * 86400 : 0}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const parts = req.query.path;
  if (!Array.isArray(parts) || parts.length !== 2 || parts[0] !== 'auth' || !['login', 'refresh', 'logout'].includes(parts[1])) return res.status(404).end();
  if (req.method !== 'POST') return res.status(405).end();
  const origin = `${process.env.NODE_ENV === 'production' ? 'https' : 'http'}://${req.headers.host}`;
  if (req.headers.origin !== origin || req.headers['x-tinku-web'] !== '1') return res.status(403).json({ error: 'Origen de solicitud no permitido' });
  const action = parts[1];
  try {
    const refresh = req.cookies?.[cookieName];
    if (action === 'logout') setCookie(res, null);
    const upstream = await fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000').replace(/\/$/, '')}/auth/${action}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, redirect: 'error',
      signal: AbortSignal.timeout(15000), body: JSON.stringify(action === 'login' ? req.body : { refresh_token: refresh || null }),
    });
    const data = await upstream.json().catch(() => ({}));
    if (action === 'logout' || (action === 'refresh' && [400, 401, 403].includes(upstream.status))) setCookie(res, null);
    if (upstream.ok && data.session?.refresh_token) {
      setCookie(res, data.session.refresh_token);
      // Access token is short-lived and kept only in JS memory. No refresh token is returned.
      data.session.refresh_token = 'cookie-session';
    }
    return res.status(upstream.status).json(data);
  } catch {
    return res.status(502).json({ error: 'No se pudo conectar con la API. Intenta nuevamente.' });
  }
}
