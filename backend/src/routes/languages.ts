import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { pathParam } from '../utils/request.js';

export const languageRouter = Router();
languageRouter.get('/', asyncHandler(async (_req, res) => {
  const languages = await prisma.language.findMany({ where: { code: { in: ['en', 'zh-CN'] }, isSupported: true }, orderBy: { name: 'asc' } });
  res.json({ languages });
}));

languageRouter.get('/mine', asyncHandler(async (req, res) => {
  const languages = await prisma.userLanguage.findMany({
    where: { userId: req.userId!, languageCode: { in: ['en', 'zh-CN'] }, archivedAt: null },
    include: { language: true },
    orderBy: { enrolledAt: 'asc' },
  });
  res.json({ languages });
}));

languageRouter.post('/mine', validateBody(z.object({
  languageCode: z.enum(['en', 'zh-CN']),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional(),
  activate: z.boolean().default(true),
})), asyncHandler(async (req, res) => {
  const { languageCode, level, activate } = req.body as { languageCode: string; level?: 'Beginner' | 'Intermediate' | 'Advanced'; activate: boolean };
  const language = await prisma.language.findUnique({ where: { code: languageCode } });
  if (!language?.isSupported) throw new AppError(400, 'UNSUPPORTED_LANGUAGE', 'This learning language is not supported');
  const enrollment = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${req.userId!}))`;
    const saved = await tx.userLanguage.upsert({
      where: { userId_languageCode: { userId: req.userId!, languageCode } },
      create: { userId: req.userId!, languageCode, level },
      update: { level, archivedAt: null },
      include: { language: true },
    });
    if (activate) {
      await tx.userPreference.update({ where: { userId: req.userId! }, data: { activeLanguageCode: languageCode } });
    }
    return saved;
  });
  res.status(200).json({ enrollment });
}));

languageRouter.delete('/mine/:languageCode', asyncHandler(async (req, res) => {
  const languageCode = pathParam(req, 'languageCode');
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${req.userId!}))`;
    const preference = await tx.userPreference.findUnique({ where: { userId: req.userId! } });
    if (!preference) throw new AppError(404, 'PREFERENCES_NOT_FOUND', 'Account preferences not found');
    const enrollment = await tx.userLanguage.findUnique({
      where: { userId_languageCode: { userId: req.userId!, languageCode } },
    });
    if (!enrollment || enrollment.archivedAt) throw new AppError(404, 'LANGUAGE_NOT_ENROLLED', 'Learning language is not enrolled');
  
    const otherLanguages = await tx.userLanguage.findMany({
      where: { userId: req.userId!, archivedAt: null, languageCode: { in: ['en', 'zh-CN'], not: languageCode } },
      orderBy: { enrolledAt: 'asc' },
      take: 1,
    });
    const fallbackLanguage = otherLanguages[0];
    if (!fallbackLanguage) throw new AppError(409, 'LAST_LANGUAGE', 'Keep at least one active learning language');
      if (preference.activeLanguageCode === languageCode) {
        await tx.userPreference.update({ where: { userId: req.userId! }, data: { activeLanguageCode: fallbackLanguage.languageCode } });
      }
      await tx.userLanguage.update({
        where: { userId_languageCode: { userId: req.userId!, languageCode } },
        data: { archivedAt: new Date() },
      });
  });
  res.status(204).end();
}));
