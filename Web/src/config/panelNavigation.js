export const PANEL_ROUTES = [
  { href: '/registros', label: 'Fichas de captación', icon: 'business', roles: ['registrar', 'admin', 'master'] },
  { href: '/equipo', label: 'Registradores', icon: 'users', roles: ['admin', 'master'] },
  { href: '/dashboard', label: 'Dashboard', icon: 'dashboard', roles: ['admin', 'partner', 'master'] },
  { href: '/inicio', label: 'Inicio', icon: 'mobile', roles: ['user'] },
  { href: '/usuarios', label: 'Usuarios', icon: 'users', roles: ['master'] },
  { href: '/negocios', label: 'Negocios', icon: 'business', roles: ['admin', 'master', 'partner'] },
  { href: '/eventos', label: 'Eventos', icon: 'events', roles: ['admin', 'master'] },
  { href: '/lugares-turisticos', label: 'Lugares turísticos', icon: 'places', roles: ['admin', 'master'] },
  { href: '/categorias', label: 'Categorías', icon: 'categories', roles: ['admin', 'master'] },
  { href: '/transporte', label: 'Líneas de transporte', icon: 'transport', roles: ['admin', 'master'] },
  { href: '/revisiones', label: 'Panel de revisión', icon: 'reviews', roles: ['admin', 'master'] },
  { href: '/actualizaciones', label: 'Actualizaciones', icon: 'updates', roles: ['admin', 'master'] },
  { href: '/gestion-tinku', label: 'Gestión Tinku', icon: 'wallet', roles: ['master'] },
  { href: '/configuraciones', label: 'Configuraciones del sistema', icon: 'settings', roles: ['admin', 'master'] },
];

export const PROFILE_ROUTE = { href: '/perfil', roles: ['user', 'partner', 'registrar', 'admin', 'master'] };

export function getDefaultRoute(role) {
  return role === 'registrar' ? '/registros' : role === 'user' ? '/inicio' : '/dashboard';
}

export function getAllowedRoles(pathname) {
  if (pathname === PROFILE_ROUTE.href) return PROFILE_ROUTE.roles;
  return PANEL_ROUTES.find((route) => route.href === pathname)?.roles || [];
}
