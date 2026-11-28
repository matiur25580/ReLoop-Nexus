import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../lib/http.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrganizationMembership, requireOrganizationPermission } from '../middleware/organizationAccess.js';
import { Product } from '../models/Product.js';
import { RecoveryCase } from '../models/RecoveryCase.js';
import { Material } from '../models/Material.js';
import { calculateProductComposition, calculateRouteMetrics, SUSTAINABILITY_METHODOLOGY_VERSION } from '../services/sustainabilityMetrics.js';

const querySchema = z.object({
  window: z.enum(['30','90','365','all']).default('365'),
  productSearch: z.string().trim().max(100).optional(),
});
const router = Router({ mergeParams: true });
router.use(authenticate, requireOrganizationMembership);

router.get('/summary', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  const query = querySchema.parse(req.query);
  const organizationId = req.organizationContext?.organizationId;
  if (!organizationId) throw new HttpError(401, 'ORGANIZATION_CONTEXT_REQUIRED', 'An authenticated organization context is required.');
  const tenantId = new mongoose.Types.ObjectId(organizationId);
  const since = query.window === 'all' ? null : new Date(Date.now() - Number(query.window) * 24 * 60 * 60 * 1000);
  const recoveryMatch: Record<string, unknown> = { organizationId: tenantId, status: 'completed' };
  if (since) recoveryMatch.recoveredAt = { $gte: since };

  const productFilter: Record<string, unknown> = { organizationId: tenantId };
  if (query.productSearch) {
    const search = escapeRegex(query.productSearch);
    productFilter.$or = [{ sku: { $regex: search, $options: 'i' } }, { name: { $regex: search, $options: 'i' } }];
  }

  const [completedCaseCount, recoveredLines, productCount, products] = await Promise.all([
    RecoveryCase.countDocuments(recoveryMatch),
    RecoveryCase.aggregate([
      { $match: recoveryMatch },
      { $unwind: '$recoveryMaterials' },
      { $lookup: {
        from: Material.collection.name,
        let: { materialId: '$recoveryMaterials.materialId' },
        pipeline: [
          { $match: { $expr: { $and: [
            { $eq: ['$_id', '$materialId'] },
            { $eq: ['$organizationId', tenantId] },
          ] } } },
          { $project: { category: 1 } },
        ],
        as: 'catalogMaterial',
      } },
      { $unwind: { path: '$catalogMaterial', preserveNullAndEmptyArrays: true } },
      { $project: {
        quantity: '$recoveryMaterials.quantity',
        unitOfMeasure: '$recoveryMaterials.unitOfMeasure',
        recoveryRoute: '$recoveryMaterials.recoveryRoute',
        materialCategory: '$catalogMaterial.category',
        materialCode: '$catalogMaterial.materialCode',
      } },
    ]),
    Product.countDocuments(productFilter),
    Product.find(productFilter)
      .select('sku name productType components')
      .sort({ sku: 1 }).limit(50)
      .populate({
        path: 'components.componentId',
        match: { organizationId: tenantId },
        select: 'massGrams materialId componentCode name',
        populate: {
          path: 'materialId',
          match: { organizationId: tenantId },
          select: 'recycledContentPercent renewableContentPercent recycledContentDeclared renewableContentDeclared category materialCode name',
        },
      })
      .lean(),
  ]);

  const routeMetrics = calculateRouteMetrics(recoveredLines);
  const categoryTotals = new Map<string, number>();
  for (const line of recoveredLines as Array<{ quantity: number; unitOfMeasure: string; recoveryRoute: string; materialCategory?: string }>) {
    const kg = line.unitOfMeasure === 'kg' ? line.quantity : line.unitOfMeasure === 'g' ? line.quantity / 1000 : line.unitOfMeasure === 'tonne' ? line.quantity * 1000 : null;
    if (kg !== null) {
      const category = line.materialCategory ?? 'uncategorized';
      categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + kg);
    }
  }

  const productMetrics = (products as any[]).map(product => {
    const composition = calculateProductComposition((product.components ?? []).map((line: any) => {
      const component = line.componentId;
      const material = component && typeof component === 'object' ? component.materialId : null;
      return {
        quantity: line.quantity,
        unitOfMeasure: line.unitOfMeasure,
        component: component && typeof component === 'object' ? {
          massGrams: component.massGrams,
          material: material && typeof material === 'object' ? material : null,
        } : null,
      };
    }));
    return { productId: String(product._id), sku: product.sku, name: product.name, productType: product.productType, ...composition };
  });

  res.json({
    methodologyVersion: SUSTAINABILITY_METHODOLOGY_VERSION,
    generatedAt: new Date().toISOString(),
    reportingWindow: query.window === 'all' ? 'all-time' : `last-${query.window}-days`,
    recovery: {
      completedCaseCount,
      ...routeMetrics,
      materialCategories: [...categoryTotals.entries()].map(([category, quantityKg]) => ({ category, quantityKg: round(quantityKg) })).sort((a,b) => b.quantityKg-a.quantityKg),
    },
    products: { total: productCount, returned: productMetrics.length, truncated: productCount > productMetrics.length, items: productMetrics },
    methodology: {
      recoveryScope: 'Completed recovery cases only, filtered by recoveredAt within the selected reporting window.',
      diversionRate: 'Reuse + remanufacture + recycle mass divided by all converted recovered mass. Energy recovery and disposal are not counted as material circularity.',
      massConversion: 'kg, g and tonne are converted to kg. Litre, m2, m3 and piece are excluded from mass totals and reported separately without conversion.',
      productComposition: 'Estimated from catalogued component massGrams multiplied by BOM quantity. Only piece/set quantities are included. Recycled/renewable percentages are weighted over component mass with a declared catalog percentage.',
      exclusions: ['No carbon-equivalent savings or avoided-emissions calculation.', 'No lifecycle assessment or regulatory conformity determination.', 'No independent verification of operator-entered recovery quantities or catalog composition values.'],
    },
  });
}));

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
export { router as sustainabilityRouter };
