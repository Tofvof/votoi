import { Router } from 'express';
import { Prisma, PronunciationScheme, SkillLevel } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireEnrollment } from '../middleware/language.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { pathParam } from '../utils/request.js';
import { CEFR_LEVELS } from '../services/vocabularyClassification.js';
import { paginationMeta, paginationOffset } from '../utils/pagination.js';

export const vocabularyRouter = Router();
const pronunciationSchema = z.object({ scheme: z.nativeEnum(PronunciationScheme), value: z.string().trim().min(1).max(200) });
const exampleSchema = z.object({
  sentence: z.string().trim().min(1).max(2000),
  translation: z.string().trim().max(2000).nullable().optional(),
  translationLanguageCode: z.string().min(2).max(10).nullable().optional(),
});
const createSchema = z.object({
  languageCode: z.string().min(2).max(10),
  word: z.string().trim().min(1).max(200),
  partOfSpeech: z.string().trim().max(50).nullable().optional(),
  meaning: z.string().trim().min(1).max(2000),
  meaningLanguageCode: z.string().min(2).max(10),
  definition: z.string().trim().max(4000).nullable().optional(),
  category: z.string().trim().max(100).nullable().optional(),
  level: z.nativeEnum(SkillLevel).nullable().optional(),
  pronunciations: z.array(pronunciationSchema).max(20).default([]),
  examples: z.array(exampleSchema).max(20).default([]),
});
const listQuerySchema = z.object({
  languageCode: z.string().min(2).max(10),
  search: z.string().trim().max(100).optional(),
  category: z.string().max(100).optional(),
  level: z.nativeEnum(SkillLevel).optional(),
  cefrLevel: z.enum(CEFR_LEVELS).optional(),
  domain: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u).optional(),
  subdomain: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u).optional(),
  examTag: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u).optional(),
  status: z.enum(['learned', 'unlearned']).optional(),
  favorite: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  daily: z.literal('true').optional(),
  page: z.coerce.number().int().min(1).safe().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const itemInclude = Prisma.validator<Prisma.VocabularyItemInclude>()({
  pronunciations: true,
  examples: { include: { translationLanguage: { select: { code: true, name: true } } } },
  senses: {
    orderBy: [{ sourceEntryId: 'asc' }, { senseIndex: 'asc' }],
    include: {
      domainClassifications: {
        include: { domain: { include: { parent: true } } },
        orderBy: { domainId: 'asc' },
      },
      cefrClassification: true,
    },
  },
  cefrClassifications: { orderBy: [{ partOfSpeech: 'asc' }] },
  examTagAssignments: {
    include: { tag: true },
    orderBy: [{ tagId: 'asc' }, { sourceName: 'asc' }],
  },
  progress: { where: { userId: '' } },
});

async function assertEnrolled(userId: string, languageCode: string) {
  const enrollment = await prisma.userLanguage.findUnique({
    where: { userId_languageCode: { userId, languageCode } },
  });
  if (!enrollment || enrollment.archivedAt) throw new AppError(403, 'LANGUAGE_NOT_ENROLLED', 'Enroll in this learning language before accessing its vocabulary');
}

vocabularyRouter.get('/', asyncHandler(async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  const { languageCode, page, limit } = query;
  await assertEnrolled(req.userId!, languageCode);
  const filters: Prisma.VocabularyItemWhereInput[] = [];
  if (query.search) {
    filters.push({ OR: [
      { word: { contains: query.search, mode: 'insensitive' } },
      { pronunciations: { some: { value: { contains: query.search, mode: 'insensitive' } } } },
      { meaning: { contains: query.search, mode: 'insensitive' } },
      { definition: { contains: query.search, mode: 'insensitive' } },
      { senses: { some: { translation: { contains: query.search, mode: 'insensitive' } } } },
    ] });
  }
  if (query.status === 'learned') filters.push({ progress: { some: { userId: req.userId!, isLearned: true } } });
  if (query.status === 'unlearned') filters.push({ progress: { none: { userId: req.userId!, isLearned: true } } });
  if (query.favorite === true) filters.push({ progress: { some: { userId: req.userId!, isFavorite: true } } });
  if (query.favorite === false) filters.push({ progress: { none: { userId: req.userId!, isFavorite: true } } });
  if (query.cefrLevel) {
    filters.push({ OR: [
      {
        cefrClassifications: {
          some: {
            cefrLevel: query.cefrLevel,
            classificationStatus: { in: ['VERIFIED', 'ESTIMATED'] },
          },
        },
      },
      {
        senses: {
          some: {
            cefrClassification: {
              is: {
                cefrLevel: query.cefrLevel,
                classificationStatus: { in: ['VERIFIED', 'ESTIMATED'] },
              },
            },
          },
        },
      },
    ] });
  }
  if (query.domain) {
    filters.push({
      senses: {
        some: {
          domainClassifications: {
            some: {
              classificationStatus: { in: ['VERIFIED', 'ESTIMATED'] },
              domain: {
                OR: [
                  { slug: query.domain },
                  { parent: { is: { slug: query.domain } } },
                ],
              },
            },
          },
        },
      },
    });
  }
  if (query.subdomain) {
    filters.push({
      senses: {
        some: {
          domainClassifications: {
            some: {
              classificationStatus: { in: ['VERIFIED', 'ESTIMATED'] },
              domain: { slug: query.subdomain },
            },
          },
        },
      },
    });
  }
  if (query.examTag) {
    filters.push({
      examTagAssignments: {
        some: {
          tag: { slug: query.examTag },
          classificationStatus: { in: ['VERIFIED', 'ESTIMATED'] },
        },
      },
    });
  }
  const where: Prisma.VocabularyItemWhereInput = {
    languageCode,
    OR: [{ ownerId: null }, { ownerId: req.userId! }],
    ...(query.category ? { category: query.category } : {}),
    ...(query.level ? { level: query.level } : {}),
    ...(filters.length ? { AND: filters } : {}),
  };
  const total = await prisma.vocabularyItem.count({ where });
  const offset = query.daily && limit === 1 && total ? Math.floor(Date.now() / 86400000) % total : paginationOffset(page, limit, total);
  const items = offset === null ? [] : await prisma.vocabularyItem.findMany({
      where,
      include: { ...itemInclude, progress: { where: { userId: req.userId! } } },
      orderBy: [{ word: 'asc' }, { id: 'asc' }],
      skip: offset,
      take: limit,
    });
  const [categoryRows, domainRows, examTagRows] = await prisma.$transaction([
    prisma.vocabularyItem.findMany({
      where: { languageCode, OR: [{ ownerId: null }, { ownerId: req.userId! }] },
      select: { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' },
    }),
    prisma.vocabularyDomain.findMany({
      select: { id: true, slug: true, name: true, parent: { select: { slug: true } } },
      orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }],
    }),
    prisma.vocabularyExamTag.findMany({
      select: { id: true, slug: true, name: true, tagType: true, description: true },
      orderBy: [{ tagType: 'asc' }, { name: 'asc' }],
    }),
  ]);
  res.json({
    items: items.map(({ ownerId, progress, ...item }) => ({
      ...item,
      canEdit: ownerId === req.userId,
      progress: progress[0] ?? null,
    })),
    pagination: paginationMeta(page, limit, total),
    page,
    limit,
    total,
    categories: categoryRows.map(({ category }) => category).filter((category): category is string => Boolean(category)),
    cefrLevels: CEFR_LEVELS,
    domains: domainRows.map(({ id, slug, name, parent }) => ({ id, slug, name, parentSlug: parent?.slug ?? null })),
    examTags: examTagRows,
  });
}));

vocabularyRouter.post('/', validateBody(createSchema), asyncHandler(async (req, res) => {
  const input = req.body as z.infer<typeof createSchema>;
  await assertEnrolled(req.userId!, input.languageCode);
  const item = await prisma.vocabularyItem.create({
    data: {
      languageCode: input.languageCode,
      ownerId: req.userId!,
      word: input.word,
      normalizedWord: input.word.normalize('NFKC').toLocaleLowerCase(input.languageCode),
      partOfSpeech: input.partOfSpeech,
      meaning: input.meaning,
      meaningLanguageCode: input.meaningLanguageCode,
      definition: input.definition,
      category: input.category,
      level: input.level,
      pronunciations: { create: input.pronunciations },
      examples: { create: input.examples },
    },
    include: { pronunciations: true, examples: true, senses: true },
  });
  const { ownerId: _ownerId, ...createdItem } = item;
  res.status(201).json({ item: { ...createdItem, canEdit: true } });
}));

vocabularyRouter.patch('/:id/progress', validateBody(z.object({
  isLearned: z.boolean().optional(),
  isFavorite: z.boolean().optional(),
  reviewed: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0)), asyncHandler(async (req, res) => {
  const languageCode = z.string().min(2).max(10).parse(req.query.languageCode);
  await assertEnrolled(req.userId!, languageCode);
  const item = await prisma.vocabularyItem.findFirst({
    where: { id: pathParam(req, 'id'), languageCode, OR: [{ ownerId: null }, { ownerId: req.userId! }] },
    select: { id: true },
  });
  if (!item) throw new AppError(404, 'VOCABULARY_NOT_FOUND', 'Vocabulary item not found');
  const existing = await prisma.vocabularyProgress.findUnique({
    where: { userId_vocabularyItemId: { userId: req.userId!, vocabularyItemId: item.id } },
  });
  const changes = req.body as { isLearned?: boolean; isFavorite?: boolean; reviewed?: boolean };
  const { reviewed, ...progressChanges } = changes;
  const now = new Date();
  const newlyLearned = progressChanges.isLearned === true && !existing?.isLearned;
  const trackReview = reviewed || newlyLearned;
  const reviewUpdate = trackReview ? { lastReviewedAt: now, reviewCount: { increment: 1 } } : {};
  const learnedAtUpdate = progressChanges.isLearned === false
    ? { learnedAt: null }
    : newlyLearned ? { learnedAt: now } : {};
  const progress = await prisma.vocabularyProgress.upsert({
    where: { userId_vocabularyItemId: { userId: req.userId!, vocabularyItemId: item.id } },
    create: {
      userId: req.userId!, languageCode, vocabularyItemId: item.id,
      ...progressChanges,
      ...(progressChanges.isLearned ? { learnedAt: now } : {}),
      ...(trackReview ? { lastReviewedAt: now, reviewCount: 1 } : {}),
    },
    update: {
      ...progressChanges,
      ...learnedAtUpdate,
      ...reviewUpdate,
    },
  });
  res.json({ progress });
}));

vocabularyRouter.patch('/:id', validateBody(createSchema.partial().omit({ languageCode: true }).extend({
  pronunciations: z.array(pronunciationSchema).max(20).optional(),
  examples: z.array(exampleSchema).max(20).optional(),
}).refine((value) => Object.keys(value).length > 0)), asyncHandler(async (req, res) => {
  const input = req.body as z.infer<ReturnType<typeof createSchema.partial>>;
  const current = await prisma.vocabularyItem.findFirst({ where: { id: pathParam(req, 'id'), ownerId: req.userId! } });
  if (!current) throw new AppError(404, 'VOCABULARY_NOT_FOUND', 'Vocabulary item not found or not editable');
  await assertEnrolled(req.userId!, current.languageCode);
  const { pronunciations, examples, ...fields } = input;
  const item = await prisma.$transaction(async (tx) => {
    if (pronunciations) {
      await tx.vocabularyPronunciation.deleteMany({ where: { vocabularyItemId: current.id } });
      if (pronunciations.length) await tx.vocabularyPronunciation.createMany({ data: pronunciations.map((value) => ({ ...value, vocabularyItemId: current.id })) });
    }
    if (examples) {
      await tx.vocabularyExample.deleteMany({ where: { vocabularyItemId: current.id } });
      if (examples.length) await tx.vocabularyExample.createMany({ data: examples.map((value) => ({ ...value, vocabularyItemId: current.id })) });
    }
    return tx.vocabularyItem.update({
      where: { id: current.id },
      data: {
        ...fields,
        ...(fields.word ? { normalizedWord: fields.word.normalize('NFKC').toLocaleLowerCase(current.languageCode) } : {}),
      },
      include: { pronunciations: true, examples: true, senses: true },
    });
  });
  const { ownerId: _ownerId, ...updatedItem } = item;
  res.json({ item: { ...updatedItem, canEdit: true } });
}));

vocabularyRouter.delete('/:id', asyncHandler(async (req, res) => {
  const item = await prisma.vocabularyItem.findFirst({ where: { id: pathParam(req, 'id'), ownerId: req.userId! } });
  if (!item) throw new AppError(404, 'VOCABULARY_NOT_FOUND', 'Vocabulary item not found or not deletable');
  await assertEnrolled(req.userId!, item.languageCode);
  await prisma.$transaction(async (tx) => {
    await tx.flashcard.deleteMany({
      where: { vocabularyItemId: item.id, deck: { ownerId: req.userId! } },
    });
    await tx.vocabularyItem.delete({ where: { id: item.id } });
  });
  res.status(204).end();
}));

vocabularyRouter.get('/:id', asyncHandler(async (req, res) => {
  const languageCode = z.string().min(2).max(10).parse(req.query.languageCode);
  await assertEnrolled(req.userId!, languageCode);
  const item = await prisma.vocabularyItem.findFirst({
    where: { id: pathParam(req, 'id'), languageCode, OR: [{ ownerId: null }, { ownerId: req.userId! }] },
    include: {
      ...itemInclude,
      progress: { where: { userId: req.userId! } },
    },
  });
  if (!item) throw new AppError(404, 'VOCABULARY_NOT_FOUND', 'Vocabulary item not found');
  const { ownerId, progress, ...details } = item;
  res.json({ item: { ...details, canEdit: ownerId === req.userId, progress: progress[0] ?? null } });
}));
