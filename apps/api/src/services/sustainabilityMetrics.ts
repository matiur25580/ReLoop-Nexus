export const SUSTAINABILITY_METHODOLOGY_VERSION = '1.0.0';

const MASS_TO_KG: Record<string, number> = {
  kg: 1,
  g: 0.001,
  tonne: 1000,
};

export function quantityToKilograms(quantity: number, unit: string): number | null {
  const factor = MASS_TO_KG[unit];
  if (!Number.isFinite(quantity) || quantity < 0 || factor === undefined) return null;
  return quantity * factor;
}

export function calculateRouteMetrics(lines: Array<{ quantity: number; unitOfMeasure: string; recoveryRoute: string }>) {
  const routes = new Map<string, number>();
  const unconverted = new Map<string, number>();
  let totalMassKg = 0;

  for (const line of lines) {
    const kilograms = quantityToKilograms(line.quantity, line.unitOfMeasure);
    if (kilograms === null) {
      const key = `${line.recoveryRoute}:${line.unitOfMeasure}`;
      unconverted.set(key, (unconverted.get(key) ?? 0) + line.quantity);
      continue;
    }
    totalMassKg += kilograms;
    routes.set(line.recoveryRoute, (routes.get(line.recoveryRoute) ?? 0) + kilograms);
  }

  const reuseKg = routes.get('reuse') ?? 0;
  const remanufactureKg = routes.get('remanufacture') ?? 0;
  const recycleKg = routes.get('recycle') ?? 0;
  const materialCircularityKg = reuseKg + remanufactureKg + recycleKg;

  return {
    totalMassKg: round(totalMassKg),
    materialCircularityKg: round(materialCircularityKg),
    diversionRatePercent: totalMassKg > 0 ? round((materialCircularityKg / totalMassKg) * 100) : null,
    routes: [...routes.entries()].map(([route, quantityKg]) => ({ route, quantityKg: round(quantityKg) })).sort((a,b) => b.quantityKg-a.quantityKg),
    unconvertedQuantities: [...unconverted.entries()].map(([key, quantity]) => {
      const [route, unitOfMeasure] = key.split(':');
      return { route, unitOfMeasure, quantity: round(quantity) };
    }),
  };
}

export function calculateProductComposition(components: Array<{
  quantity: number;
  unitOfMeasure: string;
  component: {
    massGrams?: number;
    material?: { recycledContentPercent?: number; renewableContentPercent?: number; recycledContentDeclared?: boolean; renewableContentDeclared?: boolean } | null;
  } | null;
}>) {
  let knownMassGrams = 0;
  let recycledWeighted = 0;
  let renewableWeighted = 0;
  let recycledCoverageGrams = 0;
  let renewableCoverageGrams = 0;
  let unknownMassComponents = 0;

  for (const line of components) {
    const component = line.component;
    if (!component || component.massGrams === undefined || !Number.isFinite(component.massGrams) || component.massGrams < 0 || !['piece','set'].includes(line.unitOfMeasure)) {
      unknownMassComponents += 1;
      continue;
    }
    const mass = component.massGrams * line.quantity;
    knownMassGrams += mass;
    const material = component.material;
    if (material?.recycledContentDeclared === true && material.recycledContentPercent !== undefined) {
      recycledWeighted += mass * material.recycledContentPercent;
      recycledCoverageGrams += mass;
    }
    if (material?.renewableContentDeclared === true && material.renewableContentPercent !== undefined) {
      renewableWeighted += mass * material.renewableContentPercent;
      renewableCoverageGrams += mass;
    }
  }

  return {
    knownBillOfMaterialsMassGrams: round(knownMassGrams),
    recycledContentEstimatePercent: recycledCoverageGrams > 0 ? round(recycledWeighted / recycledCoverageGrams) : null,
    recycledContentCoveragePercent: knownMassGrams > 0 ? round((recycledCoverageGrams / knownMassGrams) * 100) : 0,
    renewableContentEstimatePercent: renewableCoverageGrams > 0 ? round(renewableWeighted / renewableCoverageGrams) : null,
    renewableContentCoveragePercent: knownMassGrams > 0 ? round((renewableCoverageGrams / knownMassGrams) * 100) : 0,
    unknownMassComponents,
    estimationBasis: 'BOM component massGrams × component quantity; only piece/set BOM quantities are included.',
  };
}

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
