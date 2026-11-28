import { describe, expect, it } from 'vitest';
import { calculateProductComposition, calculateRouteMetrics, quantityToKilograms } from '../services/sustainabilityMetrics.js';

describe('sustainability unit conversions', () => {
  it('converts only supported mass units to kilograms', () => {
    expect(quantityToKilograms(2, 'kg')).toBe(2);
    expect(quantityToKilograms(2500, 'g')).toBe(2.5);
    expect(quantityToKilograms(0.5, 'tonne')).toBe(500);
    expect(quantityToKilograms(4, 'piece')).toBeNull();
    expect(quantityToKilograms(-1, 'kg')).toBeNull();
  });
});

describe('recovery circularity metrics', () => {
  it('calculates material circularity from reuse, remanufacture and recycling only', () => {
    const result = calculateRouteMetrics([
      { quantity: 10, unitOfMeasure: 'kg', recoveryRoute: 'reuse' },
      { quantity: 5000, unitOfMeasure: 'g', recoveryRoute: 'recycle' },
      { quantity: 0.02, unitOfMeasure: 'tonne', recoveryRoute: 'disposal' },
      { quantity: 3, unitOfMeasure: 'piece', recoveryRoute: 'reuse' },
    ]);
    expect(result.totalMassKg).toBe(35);
    expect(result.materialCircularityKg).toBe(15);
    expect(result.diversionRatePercent).toBeCloseTo(42.86, 2);
    expect(result.unconvertedQuantities).toEqual([{ route: 'reuse', unitOfMeasure: 'piece', quantity: 3 }]);
  });

  it('returns null diversion when no mass unit can be converted', () => {
    const result = calculateRouteMetrics([{ quantity: 8, unitOfMeasure: 'piece', recoveryRoute: 'reuse' }]);
    expect(result.totalMassKg).toBe(0);
    expect(result.diversionRatePercent).toBeNull();
  });
});

describe('product material composition estimates', () => {
  it('calculates mass-weighted content percentages and coverage', () => {
    const result = calculateProductComposition([
      { quantity: 2, unitOfMeasure: 'piece', component: { massGrams: 100, material: { recycledContentPercent: 50, renewableContentPercent: 10, recycledContentDeclared: true, renewableContentDeclared: true } } },
      { quantity: 1, unitOfMeasure: 'piece', component: { massGrams: 200, material: { recycledContentPercent: 25, renewableContentPercent: 40, recycledContentDeclared: true, renewableContentDeclared: true } } },
    ]);
    expect(result.knownBillOfMaterialsMassGrams).toBe(400);
    expect(result.recycledContentEstimatePercent).toBe(37.5);
    expect(result.renewableContentEstimatePercent).toBe(25);
    expect(result.recycledContentCoveragePercent).toBe(100);
  });

  it('does not treat schema-default percentages as declared supplier data', () => {
    const result = calculateProductComposition([
      { quantity: 1, unitOfMeasure: 'piece', component: { massGrams: 250, material: { recycledContentPercent: 0, renewableContentPercent: 0, recycledContentDeclared: false, renewableContentDeclared: false } } },
    ]);
    expect(result.knownBillOfMaterialsMassGrams).toBe(250);
    expect(result.recycledContentEstimatePercent).toBeNull();
    expect(result.recycledContentCoveragePercent).toBe(0);
    expect(result.renewableContentEstimatePercent).toBeNull();
  });

  it('excludes components without known mass or non-piece BOM units from the estimate', () => {
    const result = calculateProductComposition([
      { quantity: 2, unitOfMeasure: 'kg', component: { massGrams: 100, material: { recycledContentPercent: 80, recycledContentDeclared: true } } },
      { quantity: 1, unitOfMeasure: 'piece', component: { material: { recycledContentPercent: 50, recycledContentDeclared: true } } },
    ]);
    expect(result.knownBillOfMaterialsMassGrams).toBe(0);
    expect(result.recycledContentEstimatePercent).toBeNull();
    expect(result.unknownMassComponents).toBe(2);
  });
});
