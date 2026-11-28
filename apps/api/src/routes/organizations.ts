import { Router } from 'express';
import { asyncHandler, HttpError } from '../lib/http.js';
import { Organization } from '../models/Organization.js';
import { Membership } from '../models/Membership.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrganizationMembership, requireOrganizationPermission } from '../middleware/organizationAccess.js';

export const organizationRouter = Router();
organizationRouter.use(authenticate);

organizationRouter.get('/', asyncHandler(async (req, res) => {
  const memberships = await Membership.find({ userId: req.auth?.userId, status: 'active' })
    .populate('organizationId', 'name slug status createdAt').lean();
  res.json({
    organizations: memberships.map((membership) => ({
      organization: membership.organizationId,
      role: membership.role,
      membershipId: String(membership._id),
    })),
  });
}));

organizationRouter.get('/:organizationId', requireOrganizationMembership, requireOrganizationPermission('organization:read'), asyncHandler(async (req, res) => {
  const organization = await Organization.findOne({
    _id: req.organizationContext?.organizationId, status: 'active',
  }).lean();
  if (!organization) throw new HttpError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');
  res.json({
    organization,
    membership: {
      id: req.organizationContext?.membershipId,
      role: req.organizationContext?.role,
    },
  });
}));
