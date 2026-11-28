import type { Types } from 'mongoose';

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; sessionId: string };
      organizationContext?: {
        organizationId: string;
        membershipId: string;
        role: 'owner' | 'admin' | 'member';
      };
    }
  }
}

export {};
