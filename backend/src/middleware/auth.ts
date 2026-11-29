import type { RequestHandler } from 'express';
import { prisma } from '../db/prisma.js';
import jwt from 'jsonwebtoken';
import { getConfig } from '../config/env.js';
import { AppError } from '../utils/errors.js';

interface AccessClaims extends jwt.JwtPayload {
  sub: string;
  sid: string;
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const authorization = req.header('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHENTICATED', 'A valid access token is required'));
    return;
  }
  try {
    const claims = jwt.verify(authorization.slice(7), getConfig().JWT_ACCESS_SECRET) as AccessClaims;
    if (typeof claims.sub !== 'string') throw new Error('Missing token subject');
    if (typeof claims.sid !== 'string') throw new Error('Missing session');
    void prisma.authSession.findFirst({
      where: { id: claims.sid, userId: claims.sub, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    }).then((session) => {
      if (!session) return next(new AppError(401, 'INVALID_SESSION', 'Sign in again'));
      req.userId = claims.sub;
      next();
    }).catch(next);
  } catch {
    next(new AppError(401, 'INVALID_TOKEN', 'The access token is invalid or expired'));
  }
};
