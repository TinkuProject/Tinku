const memory = new Map();
function read(key) {
  if (memory.has(key)) return memory.get(key);
  try { return window.localStorage.getItem(key) ?? memory.get(key) ?? null; }
  catch { return memory.get(key) ?? null; }
}
function write(key, value) {
  memory.set(key, value);
  try { window.localStorage.setItem(key, value); } catch { /* Session fallback. */ }
}
export function guideScope(user) {
  const role = user?.role || user?.profile?.role || 'guest';
  return user?.id ? `${user.id}:${role}` : 'guest';
}
export function progressKey(scope, guide) {
  return `tinku.guides.web.${encodeURIComponent(scope)}.${guide.id}.v${guide.version}`;
}
export function loadGuideProgress(scope, guide) {
  try {
    const value = JSON.parse(read(progressKey(scope, guide)) || '{}');
    return { status: ['in_progress', 'completed'].includes(value.status) ? value.status : 'not_started', stepId: typeof value.stepId === 'string' ? value.stepId : null };
  } catch { return { status: 'not_started', stepId: null }; }
}
export function saveGuideProgress(scope, guide, value) {
  write(progressKey(scope, guide), JSON.stringify(value));
}
export function claimGuideWelcome(scope) {
  const key = `tinku.guides.web.${encodeURIComponent(scope)}.welcome.v1`;
  if (read(key) !== null) return false;
  write(key, 'offered');
  return true;
}
