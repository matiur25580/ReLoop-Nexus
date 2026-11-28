import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../lib/http.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrganizationMembership, requireOrganizationPermission } from '../middleware/organizationAccess.js';
import { Material } from '../models/Material.js';
import { Component } from '../models/Component.js';
import { Product } from '../models/Product.js';
import { Supplier } from '../models/Supplier.js';
import { CatalogAuditEvent } from '../models/CatalogAuditEvent.js';

const code = z.string().trim().min(2).max(50).regex(/^[a-zA-Z0-9_-]+$/);
const id = z.string().refine(mongoose.isValidObjectId);
export const materialInput = z.object({
  materialCode: code, name: z.string().trim().min(2).max(160),
  category: z.enum(['metal','polymer','textile','glass','paper','wood','chemical','electronic','other']),
  grade: z.string().trim().max(80).optional(), description: z.string().trim().max(2000).optional(),
  recycledContentPercent: z.number().min(0).max(100).optional(), renewableContentPercent: z.number().min(0).max(100).optional(),
  densityKgM3: z.number().positive().optional(),
  unitOfMeasure: z.enum(['kg','g','tonne','litre','m2','m3','piece']),
  regulatoryReferences: z.array(z.string().trim().min(1).max(120)).max(30).optional(), status: z.enum(['active','under-review','inactive']).optional(),
}).strict();
export const componentInput = z.object({
  componentCode: code, name: z.string().trim().min(2).max(160), description: z.string().trim().max(2000).optional(),
  category: z.enum(['mechanical','electrical','packaging','structural','textile','chemical','other']),
  materialId: id, supplierId: id.optional(), massGrams: z.number().positive().optional(), status: z.enum(['active','under-review','inactive']).optional(),
}).strict();
export const productInput = z.object({
  sku: code, name: z.string().trim().min(2).max(180), description: z.string().trim().max(3000).optional(),
  productType: z.enum(['consumer','industrial','packaging','electronic','textile','other']), lifecycleStatus: z.enum(['draft','design','active','discontinued']).optional(),
  brand: z.string().trim().max(120).optional(), modelNumber: z.string().trim().max(100).optional(),
  components: z.array(z.object({ componentId: id, quantity: z.number().positive(), unitOfMeasure: z.enum(['piece','kg','g','metre','litre','set']) }).strict()).max(500).optional(),
  supplierIds: z.array(id).max(100).optional(),
}).strict();
const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(), status: z.string().max(30).optional(),
  category: z.string().max(40).optional(), sort: z.enum(['createdAt','name','updatedAt']).default('updatedAt'),
  order: z.enum(['asc','desc']).default('desc'),
});
const escapeRegex = (value: string) => [...value].map((char) => '.*+?^${}()|[]\\'.includes(char) ? '\\' + char : char).join('');
const context = (req: Express.Request) => {
  const organizationId = req.organizationContext?.organizationId;
  const userId = req.auth?.userId;
  if (!organizationId || !userId) throw new HttpError(401, 'ORGANIZATION_CONTEXT_REQUIRED', 'An authenticated organization context is required.');
  return { organizationId: new mongoose.Types.ObjectId(organizationId), userId: new mongoose.Types.ObjectId(userId) };
};
const router = Router({ mergeParams: true });
router.use(authenticate, requireOrganizationMembership);

async function list(model: any, req: Request, res: Response, searchable: string[], categoryField: string, statusField = 'status') {
  const q = listQuery.parse(req.query); const { organizationId } = context(req);
  const filter: Record<string, unknown> = { organizationId };
  if (q.status) filter[statusField] = q.status;
  if (q.category) filter[categoryField] = q.category;
  if (q.search) filter.$or = searchable.map((field) => ({ [field]: { $regex: escapeRegex(q.search!), $options: 'i' } }));
  const [items,total] = await Promise.all([model.find(filter).sort({ [q.sort]: q.order === 'asc' ? 1 : -1, _id: 1 }).skip((q.page-1)*q.limit).limit(q.limit).lean(),model.countDocuments(filter)]);
  res.json({ items, pagination: { page:q.page, limit:q.limit, total, pages:Math.ceil(total/q.limit) } });
}

router.get('/materials', requireOrganizationPermission('product:read'), asyncHandler(async (req,res)=>list(Material,req,res,['name','materialCode','grade'],'category')));
router.post('/materials', requireOrganizationPermission('product:write'), asyncHandler(async(req,res)=>{
  const input=materialInput.parse(req.body); const {organizationId,userId}=context(req);
  const material=await Material.create({...input,recycledContentDeclared:input.recycledContentPercent !== undefined,renewableContentDeclared:input.renewableContentPercent !== undefined,organizationId,createdBy:userId,updatedBy:userId});
  await CatalogAuditEvent.create({organizationId,actorUserId:userId,entityType:'material',entityId:material._id,action:'created',changedFields:Object.keys(input)});
  res.status(201).json({material});
}));
router.patch('/materials/:materialId', requireOrganizationPermission('product:write'), asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.materialId)) throw new HttpError(400,'INVALID_MATERIAL_ID','A valid material ID is required.');
  const input=materialInput.partial().omit({materialCode:true}).parse(req.body);
  if(!Object.keys(input).length) throw new HttpError(400,'EMPTY_UPDATE','At least one mutable field is required.');
  const {organizationId,userId}=context(req);
  const declaredFields: Record<string, boolean> = {};
  if (input.recycledContentPercent !== undefined) declaredFields.recycledContentDeclared = true;
  if (input.renewableContentPercent !== undefined) declaredFields.renewableContentDeclared = true;
  const material=await Material.findOneAndUpdate({_id:req.params.materialId,organizationId},{$set:{...input,...declaredFields,updatedBy:userId}},{new:true,runValidators:true,strict:'throw'});
  if(!material) throw new HttpError(404,'MATERIAL_NOT_FOUND','The material was not found.');
  await CatalogAuditEvent.create({organizationId,actorUserId:userId,entityType:'material',entityId:material._id,action:'updated',changedFields:Object.keys(input)});
  res.json({material});
}));

router.get('/materials/:materialId', requireOrganizationPermission('product:read'), asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.materialId)) throw new HttpError(400,'INVALID_MATERIAL_ID','A valid material ID is required.');
  const {organizationId}=context(req); const material=await Material.findOne({_id:req.params.materialId,organizationId}).lean();
  if(!material) throw new HttpError(404,'MATERIAL_NOT_FOUND','The material was not found.');
  res.json({material});
}));
router.delete('/materials/:materialId', requireOrganizationPermission('product:write'), asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.materialId)) throw new HttpError(400,'INVALID_MATERIAL_ID','A valid material ID is required.');
  const {organizationId,userId}=context(req); const material=await Material.findOneAndUpdate({_id:req.params.materialId,organizationId},{$set:{status:'inactive',updatedBy:userId}},{new:true});
  if(!material) throw new HttpError(404,'MATERIAL_NOT_FOUND','The material was not found.');
  await CatalogAuditEvent.create({organizationId,actorUserId:userId,entityType:'material',entityId:material._id,action:'archived',changedFields:['status']});
  res.status(204).end();
}));

router.get('/components', requireOrganizationPermission('product:read'), asyncHandler(async(req,res)=>list(Component,req,res,['name','componentCode'],'category')));
router.post('/components', requireOrganizationPermission('product:write'), asyncHandler(async(req,res)=>{
  const input=componentInput.parse(req.body); const {organizationId,userId}=context(req);
  if(!await Material.exists({_id:input.materialId,organizationId})) throw new HttpError(400,'INVALID_MATERIAL_REFERENCE','The material must belong to the active organization.');
  if(input.supplierId && !await Supplier.exists({_id:input.supplierId,organizationId})) throw new HttpError(400,'INVALID_SUPPLIER_REFERENCE','The supplier must belong to the active organization.');
  const component=await Component.create({...input,organizationId,createdBy:userId,updatedBy:userId});
  await CatalogAuditEvent.create({organizationId,actorUserId:userId,entityType:'component',entityId:component._id,action:'created',changedFields:Object.keys(input)});
  res.status(201).json({component});
}));

router.get('/components/:componentId', requireOrganizationPermission('product:read'), asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.componentId)) throw new HttpError(400,'INVALID_COMPONENT_ID','A valid component ID is required.');
  const {organizationId}=context(req); const component=await Component.findOne({_id:req.params.componentId,organizationId}).populate('materialId','materialCode name category').populate('supplierId','supplierCode name').lean();
  if(!component) throw new HttpError(404,'COMPONENT_NOT_FOUND','The component was not found.');
  res.json({component});
}));
router.patch('/components/:componentId', requireOrganizationPermission('product:write'), asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.componentId)) throw new HttpError(400,'INVALID_COMPONENT_ID','A valid component ID is required.');
  const input=componentInput.partial().omit({componentCode:true}).parse(req.body);
  if(!Object.keys(input).length) throw new HttpError(400,'EMPTY_UPDATE','At least one mutable field is required.');
  const {organizationId,userId}=context(req);
  if(input.materialId && !await Material.exists({_id:input.materialId,organizationId})) throw new HttpError(400,'INVALID_MATERIAL_REFERENCE','The material must belong to the active organization.');
  if(input.supplierId && !await Supplier.exists({_id:input.supplierId,organizationId})) throw new HttpError(400,'INVALID_SUPPLIER_REFERENCE','The supplier must belong to the active organization.');
  const component=await Component.findOneAndUpdate({_id:req.params.componentId,organizationId},{$set:{...input,updatedBy:userId}},{new:true,runValidators:true,strict:'throw'});
  if(!component) throw new HttpError(404,'COMPONENT_NOT_FOUND','The component was not found.');
  await CatalogAuditEvent.create({organizationId,actorUserId:userId,entityType:'component',entityId:component._id,action:'updated',changedFields:Object.keys(input)});
  res.json({component});
}));
router.delete('/components/:componentId', requireOrganizationPermission('product:write'), asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.componentId)) throw new HttpError(400,'INVALID_COMPONENT_ID','A valid component ID is required.');
  const {organizationId,userId}=context(req); const component=await Component.findOneAndUpdate({_id:req.params.componentId,organizationId},{$set:{status:'inactive',updatedBy:userId}},{new:true});
  if(!component) throw new HttpError(404,'COMPONENT_NOT_FOUND','The component was not found.');
  await CatalogAuditEvent.create({organizationId,actorUserId:userId,entityType:'component',entityId:component._id,action:'archived',changedFields:['status']});
  res.status(204).end();
}));

router.get('/products', requireOrganizationPermission('product:read'), asyncHandler(async(req,res)=>list(Product,req,res,['name','sku','modelNumber'],'productType','lifecycleStatus')));
router.post('/products', requireOrganizationPermission('product:write'), asyncHandler(async(req,res)=>{
  const input=productInput.parse(req.body); const {organizationId,userId}=context(req);
  const componentIds=[...new Set((input.components??[]).map(x=>x.componentId))];
  if(componentIds.length && await Component.countDocuments({_id:{$in:componentIds},organizationId})!==componentIds.length) throw new HttpError(400,'INVALID_COMPONENT_REFERENCE','Every component must belong to the active organization.');
  const supplierIds=[...new Set(input.supplierIds??[])];
  if(supplierIds.length && await Supplier.countDocuments({_id:{$in:supplierIds},organizationId})!==supplierIds.length) throw new HttpError(400,'INVALID_SUPPLIER_REFERENCE','Every supplier must belong to the active organization.');
  const product=await Product.create({...input,organizationId,createdBy:userId,updatedBy:userId});
  await CatalogAuditEvent.create({organizationId,actorUserId:userId,entityType:'product',entityId:product._id,action:'created',changedFields:Object.keys(input)});
  res.status(201).json({product});
}));
router.get('/products/:productId', requireOrganizationPermission('product:read'), asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.productId)) throw new HttpError(400,'INVALID_PRODUCT_ID','A valid product ID is required.');
  const {organizationId}=context(req);
  const product=await Product.findOne({_id:req.params.productId,organizationId}).populate('components.componentId','componentCode name category materialId').populate('supplierIds','supplierCode name').lean();
  if(!product) throw new HttpError(404,'PRODUCT_NOT_FOUND','The product was not found.');
  res.json({product});
}));
router.patch('/products/:productId', requireOrganizationPermission('product:write'), asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.productId)) throw new HttpError(400,'INVALID_PRODUCT_ID','A valid product ID is required.');
  const input=productInput.partial().omit({sku:true}).parse(req.body);
  if(!Object.keys(input).length) throw new HttpError(400,'EMPTY_UPDATE','At least one mutable field is required.');
  const {organizationId,userId}=context(req);
  if(input.components){
    const ids=[...new Set(input.components.map(x=>x.componentId))];
    if(ids.length && await Component.countDocuments({_id:{$in:ids},organizationId})!==ids.length) throw new HttpError(400,'INVALID_COMPONENT_REFERENCE','Every component must belong to the active organization.');
  }
  if(input.supplierIds){
    const ids=[...new Set(input.supplierIds)];
    if(ids.length && await Supplier.countDocuments({_id:{$in:ids},organizationId})!==ids.length) throw new HttpError(400,'INVALID_SUPPLIER_REFERENCE','Every supplier must belong to the active organization.');
  }
  const product=await Product.findOneAndUpdate({_id:req.params.productId,organizationId},{$set:{...input,updatedBy:userId},$inc:{version:1}},{new:true,runValidators:true,strict:'throw'});
  if(!product) throw new HttpError(404,'PRODUCT_NOT_FOUND','The product was not found.');
  await CatalogAuditEvent.create({organizationId,actorUserId:userId,entityType:'product',entityId:product._id,action:'updated',changedFields:Object.keys(input)});
  res.json({product});
}));
router.delete('/products/:productId', requireOrganizationPermission('product:write'), asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.productId)) throw new HttpError(400,'INVALID_PRODUCT_ID','A valid product ID is required.');
  const {organizationId,userId}=context(req);
  const product=await Product.findOneAndUpdate({_id:req.params.productId,organizationId},{$set:{lifecycleStatus:'discontinued',updatedBy:userId}},{new:true});
  if(!product) throw new HttpError(404,'PRODUCT_NOT_FOUND','The product was not found.');
  await CatalogAuditEvent.create({organizationId,actorUserId:userId,entityType:'product',entityId:product._id,action:'archived',changedFields:['lifecycleStatus']});
  res.status(204).end();
}));
export { router as catalogRouter };
