import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { pathParam } from '../utils/request.js';

export const userRouter = Router();
const profileSchema = z.object({
  fullName: z.string().trim().min(1).max(100).optional(),
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_-]+$/).nullable().optional(),
  avatarUrl: z.string().max(600000).refine((value) => value.startsWith('data:image/png;base64,') || value.startsWith('data:image/jpeg;base64,') || value.startsWith('data:image/webp;base64,') || /^https?:\/\//.test(value), 'Use an image data URL or an HTTPS image URL').nullable().optional(),
}).refine((value) => Object.keys(value).length > 0);

const preferencesSchema = z.object({
  nativeLanguageCode: z.string().min(2).max(10).optional(),
  activeLanguageCode: z.string().min(2).max(10).optional(),
  interfaceLanguageCode: z.string().min(2).max(10).optional(),
  dailyGoalWords: z.number().int().min(1).max(500).optional(),
  dailyGoalMinutes: z.number().int().min(1).max(1440).optional(),
  theme: z.enum(['dark', 'light', 'system']).optional(),
  topics: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
}).refine((value) => Object.keys(value).length > 0);

const localImportSchema = z.object({
  languages: z.array(z.object({
    languageCode: z.enum(['en', 'zh-CN']),
    level: z.enum(['Beginner', 'Intermediate', 'Advanced']).default('Beginner'),
    learnedWordIds: z.array(z.string().trim().min(1).max(200)).max(1000).default([]),
    favoriteWordIds: z.array(z.string().trim().min(1).max(200)).max(1000).default([]),
    reviewCountByWord: z.record(z.string(), z.number().int().min(0).max(100000)).default({}),
    sessions: z.array(z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      minutes: z.number().int().min(0).max(1440),
      activity: z.enum(['vocabulary', 'flashcards', 'quiz', 'toeic']),
      score: z.number().min(0).max(100).optional(),
    })).max(1000).default([]),
  })).max(8),
});

userRouter.get('/me', asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId! },
    select: {
      id: true,
      email: true,
      createdAt: true,
      profile: true,
      preferences: true,
      notificationPreferences: true,
      legacyImport: true,
      languages: { where: { archivedAt: null, languageCode: { in: ['en', 'zh-CN'] } }, include: { language: true }, orderBy: { enrolledAt: 'asc' } },
    },
  });
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
  res.json({ user });
}));

userRouter.patch('/me/profile', validateBody(profileSchema), asyncHandler(async (req, res) => {
  const profile = await prisma.userProfile.update({
    where: { userId: req.userId! },
    data: req.body,
  });
  res.json({ profile });
}));

userRouter.patch('/me/preferences', validateBody(preferencesSchema), asyncHandler(async (req, res) => {
  const data = req.body as z.infer<typeof preferencesSchema>;
  const languageCodes = [data.nativeLanguageCode, data.activeLanguageCode, data.interfaceLanguageCode].filter((code): code is string => Boolean(code));
  if (languageCodes.length) {
    const languages = await prisma.language.findMany({ where: { code: { in: languageCodes } }, select: { code: true } });
    if (languages.length !== new Set(languageCodes).size) throw new AppError(400, 'UNSUPPORTED_LANGUAGE', 'One or more selected languages are not supported');
  }
  if (data.activeLanguageCode) {
    const enrolled = await prisma.userLanguage.findUnique({
      where: { userId_languageCode: { userId: req.userId!, languageCode: data.activeLanguageCode } },
    });
    if (!enrolled || enrolled.archivedAt) throw new AppError(400, 'LANGUAGE_NOT_ENROLLED', 'Enroll in the active learning language first');
  }
  const preferences = await prisma.userPreference.update({ where: { userId: req.userId! }, data });
  res.json({ preferences });
}));

userRouter.post('/me/import-local', validateBody(localImportSchema), asyncHandler(async (req, res) => {
  const input = req.body as z.infer<typeof localImportSchema>;
  const previous = await prisma.legacyImport.findUnique({ where: { userId: req.userId! } });
  if (previous) throw new AppError(409, 'LOCAL_IMPORT_ALREADY_DONE', 'This browser workspace has already been imported');
  const codes = [...new Set(input.languages.map((language) => language.languageCode))];
  const supported = await prisma.language.findMany({ where: { code: { in: codes }, isSupported: true }, select: { code: true } });
  if (supported.length !== codes.length) throw new AppError(400, 'UNSUPPORTED_LANGUAGE', 'The import contains an unsupported learning language');

  const totals = await prisma.$transaction(async (tx) => {
    for (const { languageCode, level } of input.languages) {
      await tx.userLanguage.upsert({
        where: { userId_languageCode: { userId: req.userId!, languageCode } },
        create: { userId: req.userId!, languageCode, level },
        update: {},
      });
    }
    let vocabularyProgressCount = 0;
    let sessionCount = 0;
    for (const language of input.languages) {
      const vocabularyTerms = [...new Set([
        ...language.learnedWordIds,
        ...language.favoriteWordIds,
        ...Object.keys(language.reviewCountByWord),
      ])].map((word) => word.normalize('NFKC').toLocaleLowerCase(language.languageCode));
      const catalog = vocabularyTerms.length
        ? await tx.vocabularyItem.findMany({
          where: { languageCode: language.languageCode, ownerId: null, normalizedWord: { in: vocabularyTerms } },
          select: { id: true, normalizedWord: true },
        })
        : [];
      const learned = new Set(language.learnedWordIds.map((word) => word.normalize('NFKC').toLocaleLowerCase(language.languageCode)));
      const favorites = new Set(language.favoriteWordIds.map((word) => word.normalize('NFKC').toLocaleLowerCase(language.languageCode)));
      const progressRows = catalog.map((item) => ({
        userId: req.userId!,
        languageCode: language.languageCode,
        vocabularyItemId: item.id,
        isLearned: learned.has(item.normalizedWord),
        isFavorite: favorites.has(item.normalizedWord),
        reviewCount: language.reviewCountByWord[item.normalizedWord] ?? 0,
      }));
      if (progressRows.length) {
        const inserted = await tx.vocabularyProgress.createMany({ data: progressRows, skipDuplicates: true });
        vocabularyProgressCount += inserted.count;
      }
      const sessions = language.sessions.map((session) => {
        const startedAt = new Date(`${session.date}T12:00:00.000Z`);
        return {
          userId: req.userId!,
          languageCode: language.languageCode,
          activity: session.activity === 'toeic' ? 'TOEIC' as const : session.activity === 'flashcards' ? 'FLASHCARDS' as const : session.activity === 'quiz' ? 'QUIZ' as const : 'VOCABULARY' as const,
          startedAt,
          endedAt: new Date(startedAt.getTime() + session.minutes * 60000),
          durationSec: session.minutes * 60,
          score: session.score,
        };
      });
      if (sessions.length) {
        await tx.learningSession.createMany({ data: sessions });
        sessionCount += sessions.length;
      }
    }
    await tx.legacyImport.create({ data: { userId: req.userId! } });
    return { vocabularyProgressCount, sessionCount };
  });
  res.status(201).json({ imported: totals });
}));

userRouter.get('/me/sessions', asyncHandler(async (req, res) => {
  const sessions = await prisma.authSession.findMany({
    where: { userId: req.userId!, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ sessions });
}));

userRouter.delete('/me/sessions/:id', asyncHandler(async (req, res) => {
  const sessionId = pathParam(req, 'id');
  const result = await prisma.authSession.updateMany({
    where: { id: sessionId, userId: req.userId!, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (!result.count) throw new AppError(404, 'SESSION_NOT_FOUND', 'Active session not found');
  res.status(204).end();
}));

userRouter.patch('/me/password', validateBody(z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10).max(128).refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Use at most 72 UTF-8 bytes"),
})), asyncHandler(async (req, res) => {
  const input = req.body as { currentPassword: string; newPassword: string };
  const user = await prisma.user.findUnique({ where: { id: req.userId! } });
  if (!user || !(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
    throw new AppError(400, 'CURRENT_PASSWORD_INVALID', 'Current password is incorrect');
  }
  const passwordHash = await bcrypt.hash(input.newPassword, 12);
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.authSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  res.status(204).end();
}));

userRouter.delete('/me', validateBody(z.object({
  password: z.string().min(1).max(128),
  confirmation: z.literal('DELETE'),
})), asyncHandler(async (req, res) => {
  const input = req.body as { password: string; confirmation: 'DELETE' };
  const user = await prisma.user.findUnique({ where: { id: req.userId! } });
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    throw new AppError(400, 'CURRENT_PASSWORD_INVALID', 'Current password is incorrect');
  }
  await prisma.user.delete({ where: { id: user.id } });
  res.status(204).end();
}));
