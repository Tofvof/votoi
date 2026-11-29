import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireEnrollment } from '../middleware/language.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { paginationMeta, paginationOffset, paginationQuerySchema } from '../utils/pagination.js';
import { pathParam } from '../utils/request.js';

export const flashcardRouter = Router();
flashcardRouter.get('/languages/:languageCode/decks', requireEnrollment(), asyncHandler(async (req, res) => {
  const query = paginationQuerySchema.parse(req.query);
  const where = { ownerId: req.userId!, languageCode: pathParam(req, 'languageCode') };
  const total = await prisma.flashcardDeck.count({ where });
  const offset = paginationOffset(query.page, query.limit, total);
  const decks = offset === null ? [] : await prisma.flashcardDeck.findMany({
      where,
      include: { _count: { select: { cards: true } } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      skip: offset,
      take: query.limit,
    });
  res.json({ decks, pagination: paginationMeta(query.page, query.limit, total) });
}));

flashcardRouter.post('/decks', validateBody(z.object({
  languageCode: z.string().min(2).max(10),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).nullable().optional(),
})), asyncHandler(async (req, res) => {
  const input = req.body as { languageCode: string; title: string; description?: string | null };
  await assertDeckLanguage(req.userId!, input.languageCode);
  const deck = await prisma.flashcardDeck.create({ data: { ...input, ownerId: req.userId! } });
  res.status(201).json({ deck });
}));

flashcardRouter.post('/languages/:languageCode/decks/from-vocabulary', requireEnrollment(), asyncHandler(async (req, res) => {
  const languageCode = pathParam(req, 'languageCode');
  const vocabulary = await prisma.vocabularyItem.findMany({
    where: { languageCode, OR: [{ ownerId: req.userId! }, { ownerId: null, progress: { some: { userId: req.userId! } } }] },
    select: { id: true, word: true, meaning: true, senses: { select: { translation: true }, orderBy: { senseIndex: 'asc' } } },
    orderBy: [{ word: 'asc' }, { id: 'asc' }],
  });
  if (!vocabulary.length) throw new AppError(409, 'VOCABULARY_EMPTY', 'Save a word or mark one learned before creating a review deck');

  const deck = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${req.userId!}), hashtext(${languageCode}))`;
    const existing = await tx.flashcardDeck.findFirst({
      where: { ownerId: req.userId!, languageCode, title: 'Vocabulary review' },
      select: { id: true },
    });
    const savedDeck = existing ?? await tx.flashcardDeck.create({
      data: { ownerId: req.userId!, languageCode, title: 'Vocabulary review', description: 'Cards generated from your vocabulary library.' },
      select: { id: true },
    });
    const linkedCards = await tx.flashcard.findMany({
      where: { deckId: savedDeck.id, vocabularyItemId: { in: vocabulary.map(({ id }) => id) } },
      select: { vocabularyItemId: true },
    });
    const linkedIds = new Set(linkedCards.map(({ vocabularyItemId }) => vocabularyItemId));
    const cards = vocabulary.filter((item) => !linkedIds.has(item.id));
    if (cards.length) {
      const currentCount = await tx.flashcard.count({ where: { deckId: savedDeck.id } });
      await tx.flashcard.createMany({
        data: cards.map((item, index) => ({
          deckId: savedDeck.id,
          languageCode,
          vocabularyItemId: item.id,
          front: item.word,
          back: [...new Set(item.senses.map(({ translation }) => translation))].join('; ') || item.meaning,
          sortOrder: currentCount + index,
        })),
      });
    }
    return tx.flashcardDeck.findUniqueOrThrow({
      where: { id: savedDeck.id },
      include: { _count: { select: { cards: true } } },
    });
  });
  res.status(200).json({ deck });
}));

flashcardRouter.get('/decks/:deckId', asyncHandler(async (req, res) => {
  const query = paginationQuerySchema.parse(req.query);
  const deck = await prisma.flashcardDeck.findFirst({
    where: { id: pathParam(req, 'deckId'), ownerId: req.userId! },
  });
  if (!deck) throw new AppError(404, 'DECK_NOT_FOUND', 'Flashcard deck not found');
  const cardWhere = { deckId: deck.id };
  const total = await prisma.flashcard.count({ where: cardWhere });
  const offset = paginationOffset(query.page, query.limit, total);
  const cards = offset === null ? [] : await prisma.flashcard.findMany({
      where: cardWhere,
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      skip: offset,
      take: query.limit,
      include: {
        vocabularyItem: {
          include: {
            pronunciations: true,
            examples: true,
            senses: { orderBy: [{ sourceEntryId: 'asc' }, { senseIndex: 'asc' }] },
          },
        },
      },
    });
  res.json({ deck: { ...deck, cards }, pagination: paginationMeta(query.page, query.limit, total) });
}));

flashcardRouter.patch('/decks/:deckId', validateBody(z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0)), asyncHandler(async (req, res) => {
  const deck = await prisma.flashcardDeck.findFirst({ where: { id: pathParam(req, 'deckId'), ownerId: req.userId! } });
  if (!deck) throw new AppError(404, 'DECK_NOT_FOUND', 'Flashcard deck not found');
  const updated = await prisma.flashcardDeck.update({ where: { id: deck.id }, data: req.body });
  res.json({ deck: updated });
}));

flashcardRouter.delete('/decks/:deckId', asyncHandler(async (req, res) => {
  const deck = await prisma.flashcardDeck.findFirst({ where: { id: pathParam(req, 'deckId'), ownerId: req.userId! } });
  if (!deck) throw new AppError(404, 'DECK_NOT_FOUND', 'Flashcard deck not found');
  await prisma.flashcardDeck.delete({ where: { id: deck.id } });
  res.status(204).end();
}));

flashcardRouter.post('/decks/:deckId/cards', validateBody(z.object({
  front: z.string().trim().min(1).max(2000),
  back: z.string().trim().min(1).max(4000),
  vocabularyItemId: z.string().uuid().nullable().optional(),
})), asyncHandler(async (req, res) => {
  const deck = await prisma.flashcardDeck.findFirst({ where: { id: pathParam(req, 'deckId'), ownerId: req.userId! } });
  if (!deck) throw new AppError(404, 'DECK_NOT_FOUND', 'Flashcard deck not found');
  const input = req.body as { front: string; back: string; vocabularyItemId?: string | null };
  if (input.vocabularyItemId) {
    const item = await prisma.vocabularyItem.findFirst({
      where: { id: input.vocabularyItemId, languageCode: deck.languageCode, OR: [{ ownerId: null }, { ownerId: req.userId! }] },
    });
    if (!item) throw new AppError(400, 'INVALID_VOCABULARY_ITEM', 'The vocabulary item does not exist in this language');
  }
  const sortOrder = await prisma.flashcard.count({ where: { deckId: deck.id } });
  const card = await prisma.flashcard.create({ data: { ...input, deckId: deck.id, languageCode: deck.languageCode, sortOrder } });
  res.status(201).json({ card });
}));

flashcardRouter.patch('/flashcards/:id', validateBody(z.object({
  front: z.string().trim().min(1).max(2000).optional(),
  back: z.string().trim().min(1).max(4000).optional(),
  sortOrder: z.number().int().min(0).optional(),
  vocabularyItemId: z.string().uuid().nullable().optional(),
}).refine((value) => Object.keys(value).length > 0)), asyncHandler(async (req, res) => {
  const card = await prisma.flashcard.findFirst({ where: { id: pathParam(req, 'id'), deck: { ownerId: req.userId! } } });
  if (!card) throw new AppError(404, 'FLASHCARD_NOT_FOUND', 'Flashcard not found');
  const changes = req.body as { front?: string; back?: string; sortOrder?: number; vocabularyItemId?: string | null };
  if (changes.vocabularyItemId) {
    const item = await prisma.vocabularyItem.findFirst({ where: { id: changes.vocabularyItemId, languageCode: card.languageCode, OR: [{ ownerId: null }, { ownerId: req.userId! }] } });
    if (!item) throw new AppError(400, 'INVALID_VOCABULARY_ITEM', 'The vocabulary item does not exist in this language');
  }
  const updated = await prisma.flashcard.update({ where: { id: card.id }, data: changes });
  res.json({ card: updated });
}));

flashcardRouter.delete('/flashcards/:id', asyncHandler(async (req, res) => {
  const card = await prisma.flashcard.findFirst({ where: { id: pathParam(req, 'id'), deck: { ownerId: req.userId! } } });
  if (!card) throw new AppError(404, 'FLASHCARD_NOT_FOUND', 'Flashcard not found');
  await prisma.flashcard.delete({ where: { id: card.id } });
  res.status(204).end();
}));

flashcardRouter.get('/languages/:languageCode/flashcards/due', requireEnrollment(), asyncHandler(async (req, res) => {
  const query = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    cursor: z.string().uuid().optional(),
  }).parse(req.query);
  const languageCode = pathParam(req, 'languageCode');
  const cursorCard = query.cursor ? await prisma.flashcard.findFirst({
      where: { id: query.cursor, languageCode, deck: { ownerId: req.userId! } },
      select: { id: true, deckId: true, sortOrder: true },
    }) : null;
  if (query.cursor && !cursorCard) throw new AppError(400, 'INVALID_CURSOR', 'The flashcard cursor is invalid');
  const cards = await prisma.flashcard.findMany({
    where: {
      languageCode,
      deck: { ownerId: req.userId! },
      AND: [
        {
          OR: [
            { progress: { none: { userId: req.userId! } } },
            { progress: { some: { userId: req.userId!, dueAt: { lte: new Date() } } } },
          ],
        },
        ...(cursorCard ? [{
          OR: [
            { deckId: { gt: cursorCard.deckId } },
            { deckId: cursorCard.deckId, sortOrder: { gt: cursorCard.sortOrder } },
            { deckId: cursorCard.deckId, sortOrder: cursorCard.sortOrder, id: { gt: cursorCard.id } },
          ],
        }] : []),
      ],
    },
    take: query.limit + 1,
    include: {
      progress: { where: { userId: req.userId! } },
      deck: { select: { id: true, title: true } },
      vocabularyItem: { include: { pronunciations: true, examples: true, senses: { orderBy: [{ sourceEntryId: 'asc' }, { senseIndex: 'asc' }] } } },
    },
    orderBy: [{ deckId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
  });
  const hasMore = cards.length > query.limit;
  const pageCards = cards.slice(0, query.limit);
  res.json({
    cards: pageCards.map(({ progress, ...card }) => ({ ...card, progress: progress[0] ?? null })),
    nextCursor: hasMore ? pageCards[pageCards.length - 1]?.id ?? null : null,
  });
}));

flashcardRouter.post('/flashcards/:id/review', validateBody(z.object({
  languageCode: z.string().min(2).max(10),
  known: z.boolean(),
  syncVocabulary: z.boolean().optional(),
  expectedReview: z.string().datetime().nullable().optional(),
})), asyncHandler(async (req, res) => {
  const input = req.body as { languageCode: string; known: boolean; syncVocabulary?: boolean; expectedReview?: string | null };
  await assertDeckLanguage(req.userId!, input.languageCode);
  const card = await prisma.flashcard.findFirst({
    where: { id: pathParam(req, 'id'), languageCode: input.languageCode, deck: { ownerId: req.userId! } },
  });
  if (!card) throw new AppError(404, 'FLASHCARD_NOT_FOUND', 'Flashcard not found');
  const progress = await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${card.id}))`;
    const previous = await tx.flashcardProgress.findUnique({
      where: { userId_flashcardId: { userId: req.userId!, flashcardId: card.id } },
    });
    if (input.expectedReview !== undefined && (previous?.lastReviewedAt?.toISOString() ?? null) !== input.expectedReview) {
      if (previous && previous.lastKnown === input.known) return previous;
      throw new AppError(409, 'STALE_REVIEW', 'Reload the deck before reviewing this card again');
    }
    const easeFactor = Math.max(1.3, (previous?.easeFactor ?? 2.5) + (input.known ? 0.1 : -0.2));
    const repetitions = input.known ? (previous?.repetitions ?? 0) + 1 : 0;
    const intervalDays = Math.min(3650, !input.known ? 1 : repetitions === 1 ? 1 : repetitions === 2 ? 6 : (previous?.intervalDays ?? 6) * easeFactor);
    const now = new Date();
    const saved = await tx.flashcardProgress.upsert({
      where: { userId_flashcardId: { userId: req.userId!, flashcardId: card.id } },
      create: {
        userId: req.userId!, languageCode: input.languageCode, flashcardId: card.id,
        repetitions, easeFactor, intervalDays, lastKnown: input.known, lastReviewedAt: now,
        dueAt: new Date(now.getTime() + intervalDays * 86400000),
      },
      update: {
        repetitions, easeFactor, intervalDays, lastKnown: input.known, lastReviewedAt: now,
        dueAt: new Date(now.getTime() + intervalDays * 86400000),
      },
    });
    if (input.syncVocabulary && card.vocabularyItemId) {
      const key = { userId: req.userId!, vocabularyItemId: card.vocabularyItemId };
      const word = await tx.vocabularyProgress.findUnique({where:{userId_vocabularyItemId:key}});
      await tx.vocabularyProgress.upsert({
        where:{userId_vocabularyItemId:key},
        create:{...key, languageCode:input.languageCode, isLearned:input.known, learnedAt:input.known ? now : null, lastReviewedAt:now, reviewCount:1},
        update:{isLearned:input.known, learnedAt:input.known ? word?.isLearned ? word.learnedAt : now : null, lastReviewedAt:now, reviewCount:{increment:1}},
      });
    }
    return saved;
  });
  res.json({ progress });
}));

async function assertDeckLanguage(userId: string, languageCode: string) {
  const enrollment = await prisma.userLanguage.findUnique({
    where: { userId_languageCode: { userId, languageCode } },
  });
  if (!enrollment || enrollment.archivedAt) throw new AppError(403, 'LANGUAGE_NOT_ENROLLED', 'Enroll in this learning language before accessing its flashcards');
}
