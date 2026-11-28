import { createHash, randomBytes } from 'node:crypto';
import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AccessClaims {
  userId: string;
  sessionId: string;
}

export const createAccessToken = (claims: AccessClaims): string => jwt.sign(
  { sid: claims.sessionId },
  env.JWT_ACCESS_SECRET,
  { subject: claims.userId, expiresIn: env.ACCESS_TOKEN_TTL as NonNullable<SignOptions['expiresIn']>, issuer: 'reloop-nexus' },
);

export const verifyAccessToken = (token: string): AccessClaims => {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'reloop-nexus' }) as JwtPayload;
  if (!payload.sub || typeof payload.sid !== 'string') throw new Error('Invalid access token claims');
  return { userId: payload.sub, sessionId: payload.sid };
};

export const createRefreshToken = (): string => randomBytes(48).toString('base64url');
export const hashRefreshToken = (token: string): string => createHash('sha256').update(token).digest('hex');
