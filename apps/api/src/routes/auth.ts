import { Router } from 'express';
import { Types } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { asyncHandler, HttpError } from '../lib/http.js';
import { User } from '../models/User.js';
import { Organization } from '../models/Organization.js';
import { Membership } from '../models/Membership.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import { createAccessToken, createRefreshToken, hashRefreshToken } from '../auth/tokens.js';
import { loginSchema, registerSchema } from '../auth/validation.js';
import { authenticate } from '../middleware/authenticate.js';

export const authRouter = Router();
const refreshCookie = 'reloop_refresh';
const authRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
authRouter.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/api/v1/auth',
  maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
});

async function issueSession(userId: Types.ObjectId) {
  const refreshToken = createRefreshToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  const session = await RefreshSession.create({
    userId, tokenHash: hashRefreshToken(refreshToken), expiresAt,
  });
  return { session, refreshToken, accessToken: createAccessToken({ userId: String(userId), sessionId: String(session._id) }) };
}

const safeUser = (user: { _id: Types.ObjectId; email: string; fullName: string }) => ({
  id: String(user._id), email: user.email, fullName: user.fullName,
});

authRouter.post('/register', authRateLimit, asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const existing = await User.exists({ email: input.email });
  if (existing) throw new HttpError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.');

  let userId: Types.ObjectId | undefined;
  let organizationId: Types.ObjectId | undefined;
  try {
    const user = await User.create({
      email: input.email, fullName: input.fullName, passwordHash: await hashPassword(input.password),
    });
    userId = user._id;
    const slugBase = input.organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'workspace';
    const organization = await Organization.create({
      name: input.organizationName, slug: `${slugBase}-${randomBytes(4).toString('hex')}`, createdBy: user._id,
    });
    organizationId = organization._id;
    await Membership.create({ userId: user._id, organizationId: organization._id, role: 'owner', status: 'active' });
    const issued = await issueSession(user._id);
    res.cookie(refreshCookie, issued.refreshToken, cookieOptions());
    res.status(201).json({
      user: safeUser(user),
      accessToken: issued.accessToken,
      organizations: [{ id: String(organization._id), name: organization.name, slug: organization.slug, role: 'owner' }],
    });
  } catch (error) {
    if (organizationId) await Organization.deleteOne({ _id: organizationId });
    if (userId) {
      await Membership.deleteMany({ userId });
      await User.deleteOne({ _id: userId });
    }
    throw error;
  }
}));

authRouter.post('/login', authRateLimit, asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await User.findOne({ email: input.email }).select('+passwordHash');
  if (!user || user.status !== 'active' || !(await verifyPassword(input.password, user.passwordHash))) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  const memberships = await Membership.find({ userId: user._id, status: 'active' }).populate('organizationId', 'name slug').lean();
  const issued = await issueSession(user._id);
  res.cookie(refreshCookie, issued.refreshToken, cookieOptions());
  res.json({
    user: safeUser(user),
    accessToken: issued.accessToken,
    organizations: memberships.map((membership) => {
      const organization = membership.organizationId as unknown as { _id: Types.ObjectId; name: string; slug: string };
      return { id: String(organization._id), name: organization.name, slug: organization.slug, role: membership.role };
    }),
  });
}));

authRouter.post('/refresh', asyncHandler(async (req, res) => {
  const token = req.cookies?.[refreshCookie] as string | undefined;
  if (!token) throw new HttpError(401, 'REFRESH_TOKEN_MISSING', 'A refresh session is required.');
  const previous = await RefreshSession.findOneAndUpdate(
    { tokenHash: hashRefreshToken(token), revokedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { revokedAt: new Date() } },
    { new: false },
  );
  if (!previous) throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'The refresh session is invalid or expired.');
  const user = await User.findById(previous.userId);
  if (!user || user.status !== 'active') throw new HttpError(401, 'ACCOUNT_INACTIVE', 'This account is unavailable.');
  const issued = await issueSession(user._id);
  await RefreshSession.updateOne({ _id: previous._id }, { $set: { replacedBy: issued.session._id } });
  res.cookie(refreshCookie, issued.refreshToken, cookieOptions());
  res.json({ user: safeUser(user), accessToken: issued.accessToken });
}));

authRouter.post('/logout', asyncHandler(async (req, res) => {
  const token = req.cookies?.[refreshCookie] as string | undefined;
  if (token) await RefreshSession.updateOne({ tokenHash: hashRefreshToken(token), revokedAt: null }, { $set: { revokedAt: new Date() } });
  res.clearCookie(refreshCookie, { ...cookieOptions(), maxAge: undefined });
  res.status(204).end();
}));

authRouter.get('/me', authenticate, asyncHandler(async (req, res) => {
  const user = await User.findById(req.auth?.userId);
  if (!user || user.status !== 'active') throw new HttpError(401, 'ACCOUNT_INACTIVE', 'This account is unavailable.');
  res.json({ user: safeUser(user) });
}));
