import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { getConfig } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { sendPasswordResetEmail } from '../services/email.js';

export const authRouter = Router();
const refreshCookie = 'votoi_refresh';
const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(10).max(128).refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Use at most 72 UTF-8 bytes"),
  nativeLanguageCode: z.string().min(2).max(10).default('vi'),
});
const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
});
const resetRequestLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function makeRefreshToken(sessionId: string, sessionSecret: string): string {
  return `v1.${sessionId}.${sessionSecret}.${randomBytes(16).toString('base64url')}`;
}

function parseRefreshToken(token: string): { sessionId: string; sessionSecret: string } | null {
  const match = /^v1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{22})$/u.exec(token);
  if (!match) return null;
  return { sessionId: match[1]!, sessionSecret: match[2]! };
}

function matchesTokenHash(storedHash: string | null, token: string): boolean {
  if (!storedHash) return false;
  const stored = Buffer.from(storedHash, 'hex');
  const provided = Buffer.from(hashToken(token), 'hex');
  return stored.length === provided.length && timingSafeEqual(stored, provided);
}

function makeAccessToken(userId: string, sessionId: string): string {
  const config = getConfig();
  return jwt.sign({ sub: userId, sid: sessionId }, config.JWT_ACCESS_SECRET, { expiresIn: config.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'] });
}

function setRefreshCookie(res: Parameters<Parameters<typeof authRouter.post>[1]>[1], token: string) {
  const config = getConfig();
  res.cookie(refreshCookie, token, {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: config.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Parameters<Parameters<typeof authRouter.post>[1]>[1]) {
  res.clearCookie(refreshCookie, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/v1/auth',
    secure: getConfig().COOKIE_SECURE,
  });
}

async function createSession(userId: string, req: Parameters<Parameters<typeof authRouter.post>[1]>[0], db: Pick<Prisma.TransactionClient, 'authSession'> = prisma) {
  const config = getConfig();
  const id = randomUUID();
  const sessionSecret = randomBytes(32).toString('base64url');
  const refreshToken = makeRefreshToken(id, sessionSecret);
  await db.authSession.create({
    data: {
      id,
      userId,
      refreshTokenHash: hashToken(refreshToken),
      sessionSecretHash: hashToken(sessionSecret),
      previousRefreshTokenHashes: [],
      expiresAt: new Date(Date.now() + config.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000),
      userAgent: req.get('user-agent')?.slice(0, 512),
      ipAddress: req.ip,
    },
  });
  return { refreshToken, accessToken: makeAccessToken(userId, id) };
}

const userSelection = {
  id: true,
  email: true,
  createdAt: true,
  profile: { select: { fullName: true, username: true, avatarUrl: true } },
  preferences: {
    select: {
      nativeLanguageCode: true,
      activeLanguageCode: true,
      interfaceLanguageCode: true,
      dailyGoalWords: true,
      dailyGoalMinutes: true,
      theme: true,
      topics: true,
    },
  },
} as const;

authRouter.post('/register', validateBody(registerSchema), asyncHandler(async (req, res) => {
  const input = req.body as z.infer<typeof registerSchema>;
  const nativeLanguage = await prisma.language.findUnique({ where: { code: input.nativeLanguageCode } });
  if (!nativeLanguage) throw new AppError(400, 'UNSUPPORTED_LANGUAGE', 'The selected native language is not supported');
  const passwordHash = await bcrypt.hash(input.password, 12);
  const { user, session } = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        profile: { create: { fullName: input.name } },
        preferences: {
          create: {
            nativeLanguageCode: input.nativeLanguageCode,
            activeLanguageCode: 'en',
          },
        },
        notificationPreferences: { create: {} },
      },
      select: userSelection,
    });
    await tx.userLanguage.create({ data: { userId: created.id, languageCode: 'en' } });
    return { user: created, session: await createSession(created.id, req, tx) };
  });
  setRefreshCookie(res, session.refreshToken);
  res.status(201).json({ user, accessToken: session.accessToken });
}));

authRouter.post('/login', validateBody(loginSchema), asyncHandler(async (req, res) => {
  const input = req.body as z.infer<typeof loginSchema>;
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }
  const profile = await prisma.user.findUnique({ where: { id: user.id }, select: userSelection });
  const { refreshToken, accessToken } = await createSession(user.id, req);
  setRefreshCookie(res, refreshToken);
  res.json({ user: profile, accessToken });
}));

authRouter.post('/forgot-password', resetRequestLimit, validateBody(z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
})), asyncHandler(async (req, res) => {
  const config = getConfig();
  if (!config.EMAIL_PROVIDER_API_KEY || !config.EMAIL_FROM) {
    throw new AppError(503, 'EMAIL_NOT_CONFIGURED', 'Password reset email delivery is not configured');
  }
  const { email } = req.body as { email: string };
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } });
  if (!user) {
    res.status(202).json({ message: 'If an account exists for that address, a reset link will be sent.' });
    return;
  }

  const token = randomBytes(32).toString('base64url');
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  const reset = await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    },
  });
  const resetUrl = new URL('/reset-password', config.FRONTEND_ORIGIN);
  resetUrl.searchParams.set('token', token);
  try {
    await sendPasswordResetEmail(user.email, resetUrl.toString());
  } catch (error) {
    await prisma.passwordResetToken.delete({ where: { id: reset.id } });
    throw error;
  }
  res.status(202).json({ message: 'If an account exists for that address, a reset link will be sent.' });
}));

authRouter.post('/reset-password', validateBody(z.object({
  token: z.string().min(20).max(200),
  newPassword: z.string().min(10).max(128).refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Use at most 72 UTF-8 bytes"),
})), asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body as { token: string; newPassword: string };
  const reset = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  const now = new Date();
  if (!reset || reset.usedAt || reset.expiresAt <= now) {
    throw new AppError(400, 'RESET_TOKEN_INVALID', 'The password reset link is invalid or expired');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.$transaction(async (tx) => {
    const consumed = await tx.passwordResetToken.updateMany({
      where: { id: reset.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (!consumed.count) throw new AppError(400, 'RESET_TOKEN_INVALID', 'The password reset link is invalid or expired');
    await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
    await tx.authSession.updateMany({ where: { userId: reset.userId, revokedAt: null }, data: { revokedAt: now } });
    await tx.passwordResetToken.updateMany({
      where: { userId: reset.userId, usedAt: null },
      data: { usedAt: now },
    });
  });
  res.status(204).end();
}));

authRouter.post('/refresh', asyncHandler(async (req, res) => {
  const token = req.cookies[refreshCookie] as string | undefined;
  if (!token) throw new AppError(401, 'UNAUTHENTICATED', 'A refresh session is required');
  const tokenHash = hashToken(token);
  const parsedToken = parseRefreshToken(token);
  const session = parsedToken
    ? await prisma.authSession.findUnique({ where: { id: parsedToken.sessionId } })
    : await prisma.authSession.findUnique({ where: { refreshTokenHash: tokenHash } });
  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    clearRefreshCookie(res);
    throw new AppError(401, 'INVALID_SESSION', 'The refresh session is invalid or expired');
  }
  if (parsedToken && !matchesTokenHash(session.sessionSecretHash, parsedToken.sessionSecret)) {
    clearRefreshCookie(res);
    throw new AppError(401, 'INVALID_SESSION', 'The refresh session is invalid or expired');
  }
  if (session.refreshTokenHash !== tokenHash) {
    throw new AppError(401, 'INVALID_SESSION', 'The refresh session has already been rotated or revoked');
  }
  if (!parsedToken && session.sessionSecretHash) {
    clearRefreshCookie(res);
    throw new AppError(401, 'INVALID_SESSION', 'The refresh session has already been upgraded');
  }
  const sessionSecret = parsedToken?.sessionSecret ?? randomBytes(32).toString('base64url');
  const nextToken = makeRefreshToken(session.id, sessionSecret);
  const config = getConfig();
  const now = new Date();
  const rotated = await prisma.authSession.updateMany({
    where: {
      id: session.id,
      refreshTokenHash: hashToken(token),
      revokedAt: null,
      expiresAt: { gt: now },
    },
    data: {
      refreshTokenHash: hashToken(nextToken),
      sessionSecretHash: hashToken(sessionSecret),
      ...(!parsedToken ? { previousRefreshTokenHashes: { push: tokenHash } } : {}),
      expiresAt: new Date(now.getTime() + config.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  if (!rotated.count) {
    throw new AppError(401, 'INVALID_SESSION', 'The refresh session has already been rotated or revoked');
  }
  setRefreshCookie(res, nextToken);
  res.json({ accessToken: makeAccessToken(session.userId, session.id) });
}));

authRouter.post('/logout', asyncHandler(async (req, res) => {
  const token = req.cookies[refreshCookie] as string | undefined;
  if (token) {
    const parsedToken = parseRefreshToken(token);
    await prisma.authSession.updateMany({
      where: parsedToken
        ? { id: parsedToken.sessionId, sessionSecretHash: hashToken(parsedToken.sessionSecret), revokedAt: null }
        : {
          OR: [
            { refreshTokenHash: hashToken(token) },
            { previousRefreshTokenHashes: { has: hashToken(token) } },
          ],
          revokedAt: null,
        },
      data: { revokedAt: new Date() },
    });
  }
  clearRefreshCookie(res);
  res.status(204).end();
}));

authRouter.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: userSelection });
  if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'The account no longer exists');
  res.json({ user });
}));
