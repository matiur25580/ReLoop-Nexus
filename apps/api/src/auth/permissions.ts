export type OrganizationRole = 'owner' | 'admin' | 'member';
export type OrganizationPermission =
  | 'organization:read'
  | 'organization:update'
  | 'membership:read'
  | 'membership:manage'
  | 'product:read'
  | 'product:write'
  | 'supplier:read'
  | 'supplier:write'
  | 'facility:read'
  | 'facility:write';

const permissions: Record<OrganizationRole, ReadonlySet<OrganizationPermission>> = {
  owner: new Set(['organization:read', 'organization:update', 'membership:read', 'membership:manage', 'product:read', 'product:write', 'supplier:read', 'supplier:write', 'facility:read', 'facility:write']),
  admin: new Set(['organization:read', 'organization:update', 'membership:read', 'membership:manage', 'product:read', 'product:write', 'supplier:read', 'supplier:write', 'facility:read', 'facility:write']),
  member: new Set(['organization:read', 'membership:read', 'product:read', 'supplier:read', 'facility:read']),
};

export const roleCan = (role: OrganizationRole, permission: OrganizationPermission): boolean =>
  permissions[role].has(permission);
