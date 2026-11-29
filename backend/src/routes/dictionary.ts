import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { asyncHandler } from '../utils/errors.js';
import { paginationOffset } from '../utils/pagination.js';

export const dictionaryRouter = Router();
const querySchema = z.object({
  languageCode: z.enum(['en', 'zh-CN']),
  search: z.string().trim().max(100).default(''),
  page: z.coerce.number().int().safe().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// The public dictionary contains only published catalog records and no account progress.
dictionaryRouter.get('/', asyncHandler(async (req, res) => {
  const { languageCode, search, page, limit } = querySchema.parse(req.query);
  const contains = { contains: search, mode: 'insensitive' as const };
  const where: Prisma.VocabularyItemWhereInput = {
    ownerId: null, languageCode,
    ...(search ? { OR: [{ word: contains }, { meaning: contains }, { senses: { some: { translation: contains } } }, { pronunciations: { some: { value: contains } } }] } : {}),
  };
  const total = await prisma.vocabularyItem.count({ where });
  const skip = paginationOffset(page, limit, total);
  const items = skip === null ? [] : await prisma.vocabularyItem.findMany({
    where, skip, take: limit, orderBy: [{ word: 'asc' }, { id: 'asc' }],
    select: { id: true, word: true, meaning: true, meaningLanguageCode: true, definition: true, level: true,
      category: true, partOfSpeech: true, pronunciations: true, examples: true, cefrClassifications: true,
      senses: { select: { partOfSpeech: true, translation: true, englishGloss: true, sourceName: true, sourceUrl: true, sourceLicense: true, sourceMetadata: true }, orderBy: [{sourceEntryId:'asc'},{senseIndex:'asc'}] } },
  });
  res.json({ items, total, categories: [], domains: [], examTags: [] });
}));
