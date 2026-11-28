import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const supplierCode = z.string().trim().min(2).max(40).regex(/^[a-zA-Z0-9_-]+$/);
const coordinatePair = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) });
describe('supplier and facility boundary validation', () => {
  it('accepts bounded human-readable supplier codes', () => {
    expect(supplierCode.parse('SUP-001')).toBe('SUP-001');
  });
  it('rejects unsafe supplier codes', () => {
    expect(() => supplierCode.parse('../tenant')).toThrow();
  });
  it('rejects out-of-range coordinates', () => {
    expect(() => coordinatePair.parse({ latitude: 91, longitude: 0 })).toThrow();
  });
  it('rejects incomplete coordinate pairs', () => {
    expect(() => coordinatePair.parse({ latitude: 12 })).toThrow();
  });
});
