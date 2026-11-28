import { describe, expect, it } from 'vitest';
import { publishPassportInput } from '../routes/passports.js';

describe('digital product passport input', () => {
  it('accepts a valid product identifier', () => {
    expect(publishPassportInput.parse({ productId: '507f1f77bcf86cd799439011' }).productId).toBe('507f1f77bcf86cd799439011');
  });

  it('rejects malformed identifiers and unknown tenant-controlled fields', () => {
    expect(() => publishPassportInput.parse({ productId: 'not-an-id' })).toThrow();
    expect(() => publishPassportInput.parse({ productId: '507f1f77bcf86cd799439011', organizationId: 'attacker' })).toThrow();
  });

  it('requires a product identifier', () => {
    expect(() => publishPassportInput.parse({})).toThrow();
  });
});
