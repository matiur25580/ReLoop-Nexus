import { describe, expect, it } from 'vitest';
import { integrationInput, integrationUpdate } from '../routes/admin.js';

const valid = {
  name: 'ERP Production',
  providerType: 'erp' as const,
  externalSystem: 'SAP S/4HANA',
  authenticationMode: 'api-key-reference' as const,
  secretReference: 'vault/reloop/erp-production/api-key',
  scopes: ['products:read', 'suppliers:read'],
};

describe('integration governance input validation', () => {
  it('accepts a connector registration with a vault reference rather than a credential', () => {
    const parsed = integrationInput.parse(valid);
    expect(parsed.name).toBe('ERP Production');
    expect(parsed.secretReference).toBe('vault/reloop/erp-production/api-key');
  });

  it('requires a vault reference for API key and OAuth reference modes', () => {
    expect(() => integrationInput.parse({ ...valid, secretReference: undefined })).toThrow();
    expect(() => integrationInput.parse({ ...valid, authenticationMode: 'oauth-reference', secretReference: undefined })).toThrow();
  });

  it('rejects raw credential-like values that are not vault references', () => {
    expect(() => integrationInput.parse({ ...valid, secretReference: 'sk_live_123456789' })).toThrow();
    expect(() => integrationInput.parse({ ...valid, secretReference: 'https://vault.example.com/secret' })).toThrow();
  });

  it('rejects a secret reference when authentication is disabled', () => {
    expect(() => integrationInput.parse({ ...valid, authenticationMode: 'none' })).toThrow();
    expect(integrationInput.parse({ ...valid, authenticationMode: 'none', secretReference: undefined }).authenticationMode).toBe('none');
  });

  it('rejects client-supplied tenant, actor, lifecycle and unsupported fields', () => {
    expect(() => integrationInput.parse({ ...valid, organizationId: 'attacker' })).toThrow();
    expect(() => integrationInput.parse({ ...valid, createdBy: 'attacker' })).toThrow();
    expect(() => integrationInput.parse({ ...valid, status: 'configured' })).toThrow();
    expect(() => integrationInput.parse({ ...valid, providerType: 'unknown' })).toThrow();
  });

  it('bounds scopes and notes', () => {
    expect(() => integrationInput.parse({ ...valid, scopes: Array.from({ length: 31 }, (_, i) => `scope:${i}`) })).toThrow();
    expect(() => integrationInput.parse({ ...valid, notes: 'x'.repeat(1001) })).toThrow();
  });
});

describe('integration governance updates', () => {
  it('allows mutable metadata and status but not provider or tenant reassignment', () => {
    expect(integrationUpdate.parse({ name: 'ERP staging', status: 'paused' })).toEqual({ name: 'ERP staging', status: 'paused' });
    expect(() => integrationUpdate.parse({ providerType: 'plm' })).toThrow();
    expect(() => integrationUpdate.parse({ organizationId: 'attacker' })).toThrow();
  });

  it('requires a vault reference when changing to a credential-backed authentication mode', () => {
    expect(() => integrationUpdate.parse({ authenticationMode: 'oauth-reference' })).toThrow();
    expect(integrationUpdate.parse({ authenticationMode: 'oauth-reference', secretReference: 'vault/reloop/oauth/client' }).authenticationMode).toBe('oauth-reference');
  });
});
