import { describe, expect, it } from 'vitest';
import { facilityInput, supplierInput } from '../routes/registry.js';

describe('supplier and facility request validation', () => {
  it('accepts a valid supplier payload', () => {
    expect(supplierInput.parse({ supplierCode: 'SUP-001', name: 'Northwind Components', category: 'manufacturer' }).supplierCode).toBe('SUP-001');
  });
  it('rejects unsafe supplier codes and unknown fields', () => {
    expect(() => supplierInput.parse({ supplierCode: '../tenant', name: 'Bad Supplier', category: 'manufacturer' })).toThrow();
    expect(() => supplierInput.parse({ supplierCode: 'SUP-002', name: 'Supplier', category: 'manufacturer', organizationId: 'attacker-controlled' })).toThrow();
  });
  it('accepts valid facility coordinates as a pair', () => {
    expect(facilityInput.parse({ facilityCode: 'FAC-001', name: 'Plant One', facilityType: 'manufacturing', country: 'IN', latitude: 22.57, longitude: 88.36 }).latitude).toBe(22.57);
  });
  it('rejects out-of-range and incomplete coordinates', () => {
    expect(() => facilityInput.parse({ facilityCode: 'FAC-002', name: 'Plant Two', facilityType: 'manufacturing', country: 'IN', latitude: 91, longitude: 0 })).toThrow();
    expect(() => facilityInput.parse({ facilityCode: 'FAC-003', name: 'Plant Three', facilityType: 'manufacturing', country: 'IN', latitude: 22 })).toThrow();
  });
  it('rejects malformed supplier references', () => {
    expect(() => facilityInput.parse({ facilityCode: 'FAC-004', name: 'Plant Four', facilityType: 'manufacturing', country: 'IN', supplierId: 'not-an-object-id' })).toThrow();
  });
});
