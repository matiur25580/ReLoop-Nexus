import mongoose from 'mongoose';
import type { RequestHandler } from 'express';
import { asyncHandler, HttpError } from '../lib/http.js';
import { Membership } from '../models/Membership.js';
import { Organization } from '../models/Organization.js';
import { roleCan, type OrganizationPermission } from '../auth/permissions.js';

export const requireOrganizationMembership: RequestHandler = asyncHandler(async (req, _res, next) => {
  const userId = req.auth?.userId;
  const organizationId = req.params.organizationId;
  if (!userId) throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  if (!organizationId || !mongoose.isValidObjectId(organizationId)) throw new HttpError(400, 'INVALID_ORGANIZATION_ID', 'A valid organization ID is required.');

  const membership = await Membership.findOne({
    userId, organizationId, status: 'active',
  }).lean();
  if (!membership) throw new HttpError(404, 'ORGANIZATION_NOT_FOUND', 'The organization is unavailable to this account.');

  const organization = await Organization.findOne({ _id: organizationId, status: 'active' }).select('_id').lean();
  if (!organization) throw new HttpError(404, 'ORGANIZATION_NOT_FOUND', 'The organization is unavailable.');

  req.organizationContext = {
    organizationId: String(membership.organizationId),
    membershipId: String(membership._id),
    role: membership.role as 'owner' | 'admin' | 'member',
  };
  next();
});

export const requireOrganizationPermission = (permission: OrganizationPermission): RequestHandler =>
  (req, _res, next) => {
    const role = req.organizationContext?.role;
    if (!role || !roleCan(role, permission)) {
      next(new HttpError(403, 'FORBIDDEN', 'Your organization role does not allow this action.'));
      return;
    }
    next();
  };
