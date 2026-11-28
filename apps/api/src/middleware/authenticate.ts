import type { RequestHandler } from 'express';
import { RefreshSession } from '../models/RefreshSession.js';
import { User } from '../models/User.js';
import { HttpError } from '../lib/http.js';
import { verifyAccessToken } from '../auth/tokens.js';
import { asyncHandler } from '../lib/http.js';

export const authenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
  const authorization = req.header('authorization');
  if (!authorization?.startsWith('Bearer ')) throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  let claims;
  try {
    claims = verifyAccessToken(authorization.slice(7));
  } catch {
    throw new HttpError(401, 'INVALID_ACCESS_TOKEN', 'The access token is invalid or expired.');
  }
  const session = await RefreshSession.findOne({
    _id: claims.sessionId, userId: claims.userId, revokedAt: null, expiresAt: { $gt: new Date() },
  }).select('+tokenHash').lean();
  if (!session) throw new HttpError(401, 'SESSION_REVOKED', 'This session is no longer active.');
  const activeUser = await User.exists({ _id: claims.userId, status: 'active' });
  if (!activeUser) throw new HttpError(401, 'ACCOUNT_INACTIVE', 'This account is unavailable.');
  req.auth = claims;
  next();
});
