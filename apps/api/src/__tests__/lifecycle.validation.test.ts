import { describe, expect, it } from 'vitest';
import { lifecycleEventInput, resolveNextPhase } from '../routes/lifecycle.js';

const componentId = '507f1f77bcf86cd799439011';

describe('product lifecycle event validation', () => {
  it('accepts a manufacturing event with a bounded batch reference', () => {
    const result = lifecycleEventInput.parse({ eventType: 'manufactured', batchCode: 'LOT-2026-001', notes: 'Initial production run' });
    expect(result.eventType).toBe('manufactured');
  });

  it('requires component genealogy on assembly events', () => {
    expect(() => lifecycleEventInput.parse({ eventType: 'assembled' })).toThrow();
    expect(lifecycleEventInput.parse({ eventType: 'assembled', componentIds: [componentId] }).componentIds).toEqual([componentId]);
  });

  it('requires a destination custodian for custody transfers', () => {
    expect(() => lifecycleEventInput.parse({ eventType: 'custody-transferred' })).toThrow();
    expect(lifecycleEventInput.parse({ eventType: 'custody-transferred', toCustodian: 'Regional Distributor' }).toCustodian).toBe('Regional Distributor');
  });

  it('rejects client-controlled tenant and actor fields', () => {
    expect(() => lifecycleEventInput.parse({ eventType: 'manufactured', organizationId: 'attacker', actorUserId: 'attacker' })).toThrow();
  });

  it('rejects malformed references and invalid timestamps', () => {
    expect(() => lifecycleEventInput.parse({ eventType: 'assembled', componentIds: ['not-an-object-id'] })).toThrow();
    expect(() => lifecycleEventInput.parse({ eventType: 'manufactured', occurredAt: 'yesterday' })).toThrow();
  });
});

describe('product lifecycle phase transitions', () => {
  it('allows the normal manufacture-to-use sequence', () => {
    expect(resolveNextPhase.manufactured('untracked')).toBe('manufactured');
    expect(resolveNextPhase.assembled('manufactured')).toBe('assembled');
    expect(resolveNextPhase['quality-approved']('assembled')).toBe('quality-approved');
    expect(resolveNextPhase.dispatched('quality-approved')).toBe('in-transit');
    expect(resolveNextPhase.received('in-transit')).toBe('in-use');
  });

  it('allows repair and circular end-of-life transitions', () => {
    expect(resolveNextPhase['repair-opened']('in-use')).toBe('under-repair');
    expect(resolveNextPhase['repair-completed']('under-repair')).toBe('in-use');
    expect(resolveNextPhase.retired('in-use')).toBe('retired');
    expect(resolveNextPhase.recycled('retired')).toBe('recycled');
  });

  it('rejects out-of-order and terminal-state transitions', () => {
    expect(resolveNextPhase.dispatched('manufactured')).toBeNull();
    expect(resolveNextPhase.assembled('in-use')).toBeNull();
    expect(resolveNextPhase['custody-transferred']('retired')).toBeNull();
    expect(resolveNextPhase.manufactured('recycled')).toBeNull();
  });

  it('keeps phase unchanged for a valid custody transfer', () => {
    expect(resolveNextPhase['custody-transferred']('in-use')).toBe('in-use');
  });
});
