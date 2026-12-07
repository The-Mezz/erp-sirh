import type { RoleName } from '../types/sirh';

/**
 * Rôles autorisés par écran. Aligné sur les @PreAuthorize du backend :
 * un écran est visible si le rôle peut au moins consulter ses données
 * (vue complète ou espace personnel "/me").
 * `null` = accessible à tout utilisateur connecté.
 */
const HR_ADMIN: RoleName[] = ['ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER'];

export const ROUTE_ACCESS: Record<string, RoleName[] | null> = {
  '/': [...HR_ADMIN, 'ROLE_PAYROLL_MANAGER', 'ROLE_MANAGER'],
  '/departments': HR_ADMIN,
  '/employees': null,
  // Same roles as GET /api/employees/{id}.
  '/employees/:id': [...HR_ADMIN, 'ROLE_PAYROLL_MANAGER', 'ROLE_MANAGER'],
  '/contracts': null,
  '/leaves': null,
  '/attendances': null,
  '/payroll': null,
  '/recruitment': [...HR_ADMIN, 'ROLE_MANAGER'],
  '/trainings': null,
  '/evaluations': null,
  '/users': ['ROLE_ADMIN'],
};

/** Ordre de repli quand l'écran demandé est interdit. */
const FALLBACK_ORDER = ['/', '/employees', '/leaves', '/attendances', '/payroll'];

export function canAccess(path: string, userRoles: RoleName[] | undefined): boolean {
  const allowed = ROUTE_ACCESS[path];
  if (allowed === undefined) return false;
  if (allowed === null) return true;
  return !!userRoles && allowed.some((r) => userRoles.includes(r));
}

export function firstAllowedPath(userRoles: RoleName[] | undefined): string {
  return FALLBACK_ORDER.find((p) => canAccess(p, userRoles)) ?? '/login';
}
