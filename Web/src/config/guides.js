import { GUIDE_CATALOG } from '@/generated/guides-catalog';
import { getAllowedRoles, getDefaultRoute } from './panelNavigation';

const routes = {
  business: '/negocios', events: '/eventos', transport: '/transporte',
  tourism: '/lugares-turisticos', reviews: '/revisiones', updates: '/actualizaciones',
  users: '/usuarios', economy: '/gestion-tinku', settings: '/configuraciones',
  categories: '/categorias', account: '/perfil',
};
export function guideRoute(screen, role) {
  const route = screen === 'home' ? (role === 'guest' ? '/' : getDefaultRoute(role)) : routes[screen];
  if (!route || (route !== '/' && !getAllowedRoles(route).includes(role))) return null;
  return route;
}
export function guideScreen(pathname) {
  return Object.keys(routes).find(key => routes[key] === pathname) || (['/', '/dashboard', '/inicio'].includes(pathname) ? 'home' : null);
}
export function availableGuides(role) {
  return GUIDE_CATALOG.guides.filter(guide => guide.platforms.web?.roles.includes(role));
}
export function stepsForGuide(guide, role) {
  return (guide.platforms.web?.steps || []).filter(step => (!step.roles || step.roles.includes(role)) && guideRoute(step.screen, role));
}
export function escapeGuideText(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
export function hasOpenGuideForm() {
  return [...document.querySelectorAll('form, [role="dialog"], [aria-modal="true"], .fixed')].some(node =>
    (!node.matches('form') || node.dataset.guideDirty === 'true') &&
    !node.closest('.tinku-guide-center') && node.getClientRects().length > 0 &&
    [...node.querySelectorAll('input:not([type="hidden"]):not([data-guide="search"]), textarea, select')].some(field => !field.disabled && !field.readOnly && field.getClientRects().length > 0)
  );
}
export function findGuideTarget(step) {
  const screen = document.querySelector(`[data-guide-screen="${step.screen}"]`);
  const root = screen || (step.screen === 'home' ? document.querySelector('main') || document.querySelector('#__next') : null);
  if (!root) return null;
  const selectors = {
    header: '[data-guide="header"], h1, h2', content: '[data-guide="content"]',
    navigation: '[data-guide="navigation"]', 'guide-help': '[data-guide="guide-help"]',
    search: '[data-guide="search"]', create: '[data-guide="create"]',
    tabs: '[data-guide="tabs"], [role="tablist"]',
  };
  const node = step.target === 'navigation' ? document.querySelector(selectors.navigation) : root.querySelector(selectors[step.target] || `[data-guide="${step.target}"]`) || (step.target === 'guide-help' ? document.querySelector('.tinku-guide-launch') : null) || (step.screen === 'home' && step.target === 'content' ? root : null);
  if (node && node.getClientRects().length && !node.closest('[hidden], [aria-hidden="true"], [inert]')) return node;
  return null;
}
