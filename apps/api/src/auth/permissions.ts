export type OrganizationRole = 'owner' | 'admin' | 'member';
export type OrganizationPermission =
  | 'organization:read'
  | 'organization:update'
  | 'membership:read'
  | 'membership:manage'
  | 'product:read'
  | 'product:write';

const permissions: Record<OrganizationRole, ReadonlySet<OrganizationPermission>> = {
  owner: new Set(['organization:read', 'organization:update', 'membership:read', 'membership:manage', 'product:read', 'product:write']),
  admin: new Set(['organization:read', 'organization:update', 'membership:read', 'membership:manage', 'product:read', 'product:write']),
  member: new Set(['organization:read', 'membership:read', 'product:read']),
};

export const roleCan = (role: OrganizationRole, permission: OrganizationPermission): boolean =>
  permissions[role].has(permission);
