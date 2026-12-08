/**
 * The user `BffAuthClient` hands apps after `GET /bff/me` and the sign-in calls.
 * The BFF returns the sanitised KC claims and never a token; `roles` is always an array.
 */
export interface BffUser {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  preferred_username?: string;
  given_name?: string;
  family_name?: string;
  tenantId?: string;
  roles?: string[];
  [key: string]: unknown;
}

/** The user as the BFF sends it: a single role arrives as a bare string. */
export interface BffWireUser {
  roles?: unknown;
  tenantId?: unknown;
  tenant_id?: unknown;
  [key: string]: unknown;
}

function toRoles(roles: unknown): string[] {
  if (typeof roles === 'string') {
    return roles === '' ? [] : [roles];
  }
  if (Array.isArray(roles)) {
    return roles.filter((role): role is string => typeof role === 'string');
  }
  return [];
}

function toTenantId(wire: BffWireUser): string | undefined {
  if (typeof wire.tenantId === 'string') {
    return wire.tenantId;
  }
  return typeof wire.tenant_id === 'string' ? wire.tenant_id : undefined;
}

/** Normalise a wire user: `roles` is always a `string[]`, `tenant_id` arrives as `tenantId`. */
export function toBffUser(wire: BffWireUser): BffUser {
  return { ...wire, roles: toRoles(wire.roles), tenantId: toTenantId(wire) };
}
