import { describe, expect, it } from 'vitest';
import { canTransitionRecovery, recoveryInput } from '../routes/recovery.js';

const productId = '507f1f77bcf86cd799439011';
const materialId = '507f1f77bcf86cd799439012';
const base = {
  recoveryCode: 'RCV-001', productId, reason: 'Returned product recovery assessment',
  recoveryMaterials: [{ materialId, quantity: 2.5, unitOfMeasure: 'kg', recoveryRoute: 'recycle', contaminationStatus: 'clear' }],
};

describe('recovery case validation', () => {
  it('accepts a valid material recovery plan', () => {
    expect(recoveryInput.parse(base).recoveryMaterials).toHaveLength(1);
  });

  it('requires a valid product and at least one recovered material line', () => {
    expect(() => recoveryInput.parse({ ...base, productId: 'invalid' })).toThrow();
    expect(() => recoveryInput.parse({ ...base, recoveryMaterials: [] })).toThrow();
    expect(() => recoveryInput.parse({ ...base, recoveryMaterials: [{ ...base.recoveryMaterials[0], quantity: 0 }] })).toThrow();
  });

  it('rejects tenant, actor and workflow fields supplied by a client', () => {
    expect(() => recoveryInput.parse({ ...base, organizationId: 'attacker' })).toThrow();
    expect(() => recoveryInput.parse({ ...base, createdBy: 'attacker' })).toThrow();
    expect(() => recoveryInput.parse({ ...base, status: 'completed' })).toThrow();
  });

  it('rejects unsupported recovery routes and invalid material units', () => {
    expect(() => recoveryInput.parse({ ...base, recoveryMaterials: [{ ...base.recoveryMaterials[0], recoveryRoute: 'dump' }] })).toThrow();
    expect(() => recoveryInput.parse({ ...base, recoveryMaterials: [{ ...base.recoveryMaterials[0], unitOfMeasure: 'truck' }] })).toThrow();
  });
});

describe('recovery workflow transitions', () => {
  it('enforces assessment and approval before processing', () => {
    expect(canTransitionRecovery('assessment', 'approved')).toBe(true);
    expect(canTransitionRecovery('assessment', 'processing')).toBe(false);
    expect(canTransitionRecovery('approved', 'processing')).toBe(true);
  });

  it('allows completion only from processing and makes terminal states final', () => {
    expect(canTransitionRecovery('processing', 'completed')).toBe(true);
    expect(canTransitionRecovery('approved', 'completed')).toBe(false);
    expect(canTransitionRecovery('completed', 'processing')).toBe(false);
    expect(canTransitionRecovery('rejected', 'approved')).toBe(false);
  });
});
