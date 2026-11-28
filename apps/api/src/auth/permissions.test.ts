import { describe, expect, it } from 'vitest';
import { roleCan } from './permissions.js';

describe('organization role permissions', () => {
  it('allows members to read but not manage organization settings or membership', () => {
    expect(roleCan('member', 'organization:read')).toBe(true);
    expect(roleCan('member', 'membership:manage')).toBe(false);
    expect(roleCan('member', 'organization:update')).toBe(false);
  });

  it('allows owners and admins to manage organization resources', () => {
    for (const role of ['owner', 'admin'] as const) {
      expect(roleCan(role, 'membership:manage')).toBe(true);
      expect(roleCan(role, 'product:write')).toBe(true);
    }
  });
});
