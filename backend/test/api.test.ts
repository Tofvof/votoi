import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';

const prismaMock = vi.hoisted(() => ({
  flashcard: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  flashcardDeck: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  authSession: { create: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
  quiz: { create: vi.fn() },
  quizAttempt: { findMany: vi.fn(), count: vi.fn() },
  notification: { findMany: vi.fn(), count: vi.fn() },
  vocabularyProgress: { count: vi.fn(), findUnique: vi.fn(), upsert: vi.fn() },
  vocabularyItem: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  vocabularyDomain: { findMany: vi.fn() },
  vocabularyExamTag: { findMany: vi.fn() },
  userLanguage: { findUnique: vi.fn() },
  learningSession: { findMany: vi.fn(), count: vi.fn(), aggregate: vi.fn(), groupBy: vi.fn() },
  $transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
  $queryRaw: vi.fn(),
}));

vi.mock('../src/db/prisma.js', () => ({ prisma: prismaMock }));

import { app } from '../src/app.js';
import { dateKeyInTimeZone, shiftDateKey, startOfDayInTimeZone } from '../src/utils/timezone.js';

describe('VOTOI API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.authSession.findFirst.mockResolvedValue({ id: '00000000-0000-4000-8000-000000000080' });
    process.env.EMAIL_PROVIDER_API_KEY = '';
    process.env.EMAIL_FROM = '';
    process.env.OPENAI_API_KEY = '';
  });

  it('exposes an unauthenticated health check', async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    const response = await request(app).get('/healthz');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('rejects invalid registration input before accessing persistence', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({
      name: 'Taylor',
      email: 'taylor@example.com',
      password: 'short',
      nativeLanguageCode: 'vi',
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(prismaMock.userLanguage.findUnique).not.toHaveBeenCalled();
  });

  it('requires authentication for private account endpoints', async () => {
    const response = await request(app).get('/api/v1/users/me');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('scopes flashcard lookup to the authenticated owner', async () => {
    const userId = 'c2a116f6-50d2-48f1-b7b8-35cc64937c88';
    const token = jwt.sign({ sub: userId, sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.flashcardDeck.findFirst.mockResolvedValue(null);
    const response = await request(app)
      .get('/api/v1/decks/4d9634e9-bfa4-41bf-91c3-309b7ae48cf8')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(404);
    expect(prismaMock.flashcardDeck.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ ownerId: userId }),
    }));
  });

  it('searches public vocabulary by additional translated senses', async () => {
    const userId = 'c2a116f6-50d2-48f1-b7b8-35cc64937c88';
    const token = jwt.sign({ sub: userId, sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.vocabularyItem.findMany
      .mockResolvedValueOnce([{
        id: '00000000-0000-4000-8000-000000000123',
        ownerId: null,
        word: 'bank',
        meaning: 'ngân hàng',
        meaningLanguageCode: 'vi',
        definition: null,
        partOfSpeech: 'n',
        category: 'General & Everyday',
        level: null,
        pronunciations: [],
        examples: [],
        senses: [{ sourceEntryId: 'en:bank:n', senseIndex: 1, translation: 'bờ sông', englishGloss: 'sloping land beside water', partOfSpeech: 'n' }],
        progress: [],
      }])
      .mockResolvedValueOnce([{ category: 'General & Everyday' }]);
    prismaMock.vocabularyItem.count.mockResolvedValue(1);
    prismaMock.vocabularyDomain.findMany.mockResolvedValue([]);
    prismaMock.vocabularyExamTag.findMany.mockResolvedValue([]);

    const response = await request(app)
      .get('/api/v1/vocabulary?languageCode=en&search=b%E1%BB%9D%20s%C3%B4ng')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.items[0].senses[0].translation).toBe('bờ sông');
    const where = prismaMock.vocabularyItem.findMany.mock.calls[0]?.[0].where;
    expect(where).toEqual(expect.objectContaining({
      AND: [expect.objectContaining({
        OR: expect.arrayContaining([
          expect.objectContaining({
            senses: { some: { translation: { contains: 'bờ sông', mode: 'insensitive' } } },
          }),
        ]),
      })],
    }));
  });

  it('combines CEFR, domain, subdomain, and exam-tag filters independently', async () => {
    const userId = 'c2a116f6-50d2-48f1-b7b8-35cc64937c88';
    const token = jwt.sign({ sub: userId, sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.vocabularyItem.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.vocabularyItem.count.mockResolvedValue(1);
    prismaMock.vocabularyDomain.findMany.mockResolvedValue([
      { id: 'it-technology', slug: 'it-technology', name: 'IT & Technology', parent: null },
      { id: 'it-networking', slug: 'networking', name: 'Networking', parent: { slug: 'it-technology' } },
    ]);
    prismaMock.vocabularyExamTag.findMany.mockResolvedValue([
      { id: 'toeic', slug: 'toeic', name: 'TOEIC', tagType: 'EXAM', description: 'List membership only.' },
    ]);

    const response = await request(app)
      .get('/api/v1/vocabulary?languageCode=en&cefrLevel=B1&domain=it-technology&subdomain=networking&examTag=toeic')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.cefrLevels).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    expect(response.body.domains).toEqual([
      { id: 'it-technology', slug: 'it-technology', name: 'IT & Technology', parentSlug: null },
      { id: 'it-networking', slug: 'networking', name: 'Networking', parentSlug: 'it-technology' },
    ]);
    expect(response.body.examTags[0].slug).toBe('toeic');
    const where = prismaMock.vocabularyItem.findMany.mock.calls[0]?.[0].where;
    expect(where.AND).toEqual(expect.arrayContaining([
      expect.objectContaining({
        OR: expect.arrayContaining([
          {
            cefrClassifications: {
              some: {
                cefrLevel: 'B1',
                classificationStatus: { in: ['VERIFIED', 'ESTIMATED'] },
              },
            },
          },
          {
            senses: {
              some: {
                cefrClassification: {
                  is: {
                    cefrLevel: 'B1',
                    classificationStatus: { in: ['VERIFIED', 'ESTIMATED'] },
                  },
                },
              },
            },
          },
        ]),
      }),
      expect.objectContaining({
        senses: {
          some: {
            domainClassifications: {
              some: expect.objectContaining({
                domain: {
                  OR: [
                    { slug: 'it-technology' },
                    { parent: { is: { slug: 'it-technology' } } },
                  ],
                },
              }),
            },
          },
        },
      }),
      expect.objectContaining({
        senses: {
          some: {
            domainClassifications: {
              some: expect.objectContaining({ domain: { slug: 'networking' } }),
            },
          },
        },
      }),
      expect.objectContaining({
        examTagAssignments: {
          some: {
            tag: { slug: 'toeic' },
            classificationStatus: { in: ['VERIFIED', 'ESTIMATED'] },
          },
        },
      }),
    ]));
  });

  it('filters using the added business subdomain taxonomy', async () => {
    const userId = 'c2a116f6-50d2-48f1-b7b8-35cc64937c88';
    const token = jwt.sign({ sub: userId, sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.vocabularyItem.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.vocabularyItem.count.mockResolvedValue(1);
    prismaMock.vocabularyDomain.findMany.mockResolvedValue([
      { id: 'business-office', slug: 'business-office', name: 'Business & Office', parent: null },
      {
        id: 'business-finance-accounting',
        slug: 'business-finance-accounting',
        name: 'Finance and Accounting',
        parent: { slug: 'business-office' },
      },
    ]);
    prismaMock.vocabularyExamTag.findMany.mockResolvedValue([]);

    const response = await request(app)
      .get('/api/v1/vocabulary?languageCode=en&domain=business-office&subdomain=business-finance-accounting')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.domains).toContainEqual({
      id: 'business-finance-accounting',
      slug: 'business-finance-accounting',
      name: 'Finance and Accounting',
      parentSlug: 'business-office',
    });
    const where = prismaMock.vocabularyItem.findMany.mock.calls[0]?.[0].where;
    expect(where.AND).toEqual(expect.arrayContaining([
      expect.objectContaining({
        senses: {
          some: {
            domainClassifications: {
              some: expect.objectContaining({
                domain: { slug: 'business-finance-accounting' },
              }),
            },
          },
        },
      }),
    ]));
  });

  it('rejects unsupported CEFR levels without querying persistence', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    const response = await request(app)
      .get('/api/v1/vocabulary?languageCode=en&cefrLevel=Beginner')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(prismaMock.vocabularyItem.findMany).not.toHaveBeenCalled();
    expect(prismaMock.userLanguage.findUnique).not.toHaveBeenCalled();
  });

  it('blocks archived learning languages from private study history', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: new Date() });
    const response = await request(app)
      .get('/api/v1/languages/en/sessions')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('LANGUAGE_NOT_ENROLLED');
    expect(prismaMock.learningSession.findMany).not.toHaveBeenCalled();
  });

  it('paginates session history with stable ordering and totals', async () => {
    const userId = 'c2a116f6-50d2-48f1-b7b8-35cc64937c88';
    const token = jwt.sign({ sub: userId, sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.learningSession.findMany.mockResolvedValue([]);
    prismaMock.learningSession.count.mockResolvedValue(3);

    const response = await request(app)
      .get('/api/v1/languages/en/sessions?page=2&limit=1')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.pagination).toEqual({ page: 2, limit: 1, total: 3, pageCount: 3 });
    expect(prismaMock.learningSession.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 1,
      take: 1,
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    }));
  });

  it('does not query an out-of-range session page and rejects unsafe page values', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.learningSession.count.mockResolvedValue(2);

    const outOfRange = await request(app)
      .get('/api/v1/languages/en/sessions?page=3')
      .set('Authorization', `Bearer ${token}`);
    expect(outOfRange.status).toBe(200);
    expect(outOfRange.body.sessions).toEqual([]);
    expect(prismaMock.learningSession.findMany).not.toHaveBeenCalled();

    const unsafe = await request(app)
      .get('/api/v1/languages/en/sessions?page=9007199254740992')
      .set('Authorization', `Bearer ${token}`);
    expect(unsafe.status).toBe(400);
    expect(prismaMock.learningSession.findMany).not.toHaveBeenCalled();
  });

  it('paginates quiz attempt history', async () => {
    const userId = 'c2a116f6-50d2-48f1-b7b8-35cc64937c88';
    const token = jwt.sign({ sub: userId, sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.quizAttempt.findMany.mockResolvedValue([]);
    prismaMock.quizAttempt.count.mockResolvedValue(0);

    const response = await request(app)
      .get('/api/v1/languages/en/quiz-attempts?limit=10')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.pagination).toEqual({ page: 1, limit: 10, total: 0, pageCount: 0 });
    expect(prismaMock.quizAttempt.findMany).not.toHaveBeenCalled();
  });

  it('records a new learned date once, independently from later review dates', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.vocabularyItem.findFirst.mockResolvedValue({ id: '4d9634e9-bfa4-41bf-91c3-309b7ae48cf8' });
    prismaMock.vocabularyProgress.findUnique.mockResolvedValue(null);
    prismaMock.vocabularyProgress.upsert.mockResolvedValue({ isLearned: true });

    const response = await request(app)
      .patch('/api/v1/vocabulary/4d9634e9-bfa4-41bf-91c3-309b7ae48cf8/progress?languageCode=en')
      .set('Authorization', `Bearer ${token}`)
      .send({ isLearned: true });

    expect(response.status).toBe(200);
    expect(prismaMock.vocabularyProgress.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        isLearned: true,
        learnedAt: expect.any(Date),
        lastReviewedAt: expect.any(Date),
        reviewCount: 1,
      }),
    }));
    expect(prismaMock.vocabularyProgress.upsert.mock.calls[0]?.[0].create.learnedAt)
      .toEqual(prismaMock.vocabularyProgress.upsert.mock.calls[0]?.[0].create.lastReviewedAt);
  });

  it('clears learnedAt when a word is explicitly marked unlearned', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.vocabularyItem.findFirst.mockResolvedValue({ id: '4d9634e9-bfa4-41bf-91c3-309b7ae48cf8' });
    prismaMock.vocabularyProgress.findUnique.mockResolvedValue({ isLearned: true });
    prismaMock.vocabularyProgress.upsert.mockResolvedValue({ isLearned: false });

    const response = await request(app)
      .patch('/api/v1/vocabulary/4d9634e9-bfa4-41bf-91c3-309b7ae48cf8/progress?languageCode=en')
      .set('Authorization', `Bearer ${token}`)
      .send({ isLearned: false });

    expect(response.status).toBe(200);
    expect(prismaMock.vocabularyProgress.upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({ learnedAt: null }),
    }));
  });

  it('aggregates study statistics without loading complete quiz history', async () => {
    const userId = 'c2a116f6-50d2-48f1-b7b8-35cc64937c88';
    const token = jwt.sign({ sub: userId, sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.vocabularyProgress.count.mockResolvedValueOnce(12).mockResolvedValueOnce(3).mockResolvedValueOnce(4);
    prismaMock.learningSession.aggregate.mockResolvedValue({ _sum: { durationSec: 3600 } });
    prismaMock.learningSession.findMany.mockResolvedValue([{ startedAt: new Date(), durationSec: 900 }]);
    prismaMock.learningSession.groupBy.mockResolvedValue([]);
    prismaMock.$queryRaw
      .mockResolvedValueOnce([{ date: dateKeyInTimeZone(new Date(), 'UTC') }])
      .mockResolvedValueOnce([{ attemptCount: 5, averageQuizPercent: 72.4, bestToeicPercent: 90 }]);
    prismaMock.quizAttempt.findMany.mockResolvedValue([]);
    prismaMock.quizAttempt.count.mockResolvedValue(0);

    const response = await request(app)
      .get('/api/v1/languages/en/statistics')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.statistics).toEqual(expect.objectContaining({
      vocabularyLearned: 12,
      wordsLearnedToday: 3,
      todayDate: dateKeyInTimeZone(new Date(), 'UTC'),
      favoriteWords: 4,
      studyMinutesThisMonth: 60,
      studyMinutesToday: 0,
      quizCompletedToday: false,
      bestStreakDays: 1,
      quizAttempts: 5,
      averageQuizPercent: 72,
      bestToeicPercent: 90,
    }));
    expect(prismaMock.quizAttempt.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 10 }));
    expect(prismaMock.quizAttempt.count).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ completedAt: expect.objectContaining({ gte: expect.any(Date), lt: expect.any(Date) }) }),
    }));
  });

  it('uses the requested time zone for calendar-day ranges and quiz completion', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.vocabularyProgress.count.mockResolvedValue(0);
    prismaMock.learningSession.aggregate.mockResolvedValue({ _sum: { durationSec: 0 } });
    prismaMock.learningSession.findMany.mockResolvedValue([]);
    prismaMock.learningSession.groupBy.mockResolvedValue([{ activity: 'QUIZ', _sum: { durationSec: 0 } }]);
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.quizAttempt.findMany.mockResolvedValue([]);
    prismaMock.quizAttempt.count.mockResolvedValue(1);

    const response = await request(app)
      .get('/api/v1/languages/en/statistics?timeZone=Asia%2FHo_Chi_Minh')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.statistics.quizCompletedToday).toBe(true);
    expect(response.body.statistics.todayDate).toBe(dateKeyInTimeZone(new Date(), 'Asia/Ho_Chi_Minh'));
    const progressCounts = prismaMock.vocabularyProgress.count.mock.calls;
    expect(progressCounts[1]?.[0].where.learnedAt).toEqual({
      gte: expect.any(Date),
      lt: expect.any(Date),
    });
    expect(progressCounts[1]?.[0].where.learnedAt.lt.getTime()
      - progressCounts[1]?.[0].where.learnedAt.gte.getTime()).toBe(24 * 60 * 60 * 1000);
    expect(prismaMock.quizAttempt.count).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ completedAt: { gte: expect.any(Date), lt: expect.any(Date) } }),
    }));
    expect(prismaMock.$queryRaw.mock.calls[0]).toContain('Asia/Ho_Chi_Minh');

    const invalid = await request(app)
      .get('/api/v1/languages/en/statistics?timeZone=Not%2FA%2FZone')
      .set('Authorization', `Bearer ${token}`);
    expect(invalid.status).toBe(400);
  });

  it('paginates notifications and validates the unread filter', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.notification.findMany.mockResolvedValue([]);
    prismaMock.notification.count.mockResolvedValue(2);

    const response = await request(app)
      .get('/api/v1/notifications?unread=true&page=2&limit=1')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.pagination).toEqual({ page: 2, limit: 1, total: 2, pageCount: 2 });
    expect(prismaMock.notification.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ readAt: null }),
      skip: 1,
      take: 1,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }));
  });

  it('filters read notifications when unread=false', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.notification.findMany.mockResolvedValue([]);
    prismaMock.notification.count.mockResolvedValue(1);

    const response = await request(app)
      .get('/api/v1/notifications?unread=false')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(prismaMock.notification.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ readAt: { not: null } }),
    }));
  });

  it('returns a stable cursor for due flashcard pages', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    const firstId = '4d9634e9-bfa4-41bf-91c3-309b7ae48cf8';
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.flashcard.findMany.mockResolvedValue([
      { id: firstId, progress: [] },
      { id: '5d9634e9-bfa4-41bf-91c3-309b7ae48cf8', progress: [] },
    ]);

    const response = await request(app)
      .get('/api/v1/languages/en/flashcards/due?limit=1')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.cards).toHaveLength(1);
    expect(response.body.nextCursor).toBe(firstId);
    expect(prismaMock.flashcard.findMany).toHaveBeenCalledWith(expect.objectContaining({
      take: 2,
      orderBy: [{ deckId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
    }));
  });

  it('continues due flashcard pagination after the cursor card has been reviewed', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    const cursorId = '4d9634e9-bfa4-41bf-91c3-309b7ae48cf8';
    const deckId = '6d9634e9-bfa4-41bf-91c3-309b7ae48cf8';
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.flashcard.findFirst.mockResolvedValue({ id: cursorId, deckId, sortOrder: 3 });
    prismaMock.flashcard.findMany.mockResolvedValue([]);

    const response = await request(app)
      .get(`/api/v1/languages/en/flashcards/due?cursor=${cursorId}&limit=10`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.nextCursor).toBeNull();
    expect(prismaMock.flashcard.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        AND: expect.arrayContaining([
          expect.objectContaining({
            OR: expect.arrayContaining([
              { deckId: { gt: deckId } },
              { deckId, sortOrder: { gt: 3 } },
              { deckId, sortOrder: 3, id: { gt: cursorId } },
            ]),
          }),
        ]),
      }),
    }));
  });

  it('creates a private quiz for the authenticated enrolled language', async () => {
    const userId = 'c2a116f6-50d2-48f1-b7b8-35cc64937c88';
    const token = jwt.sign({ sub: userId, sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    prismaMock.quiz.create.mockResolvedValue({ id: 'quiz-id', ownerId: userId, languageCode: 'en', questions: [] });

    const response = await request(app)
      .post('/api/v1/quizzes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        languageCode: 'en',
        title: 'My vocabulary quiz',
        category: 'Vocabulary',
        difficulty: 'Beginner',
        questions: [{
          prompt: 'Choose the correct meaning.',
          options: ['first', 'second'],
          correctOption: 1,
        }],
      });

    expect(response.status).toBe(201);
    expect(prismaMock.quiz.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ ownerId: userId, languageCode: 'en', isPublished: false }),
    }));
  });

  it('rejects a quiz whose correct option is outside its choices', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    const response = await request(app)
      .post('/api/v1/quizzes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        languageCode: 'en',
        title: 'Invalid quiz',
        category: 'Vocabulary',
        questions: [{ prompt: 'Choose.', options: ['Only option'], correctOption: 1 }],
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(prismaMock.quiz.create).not.toHaveBeenCalled();
  });

  it('keeps TOEIC quiz creation English-only', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    const response = await request(app)
      .post('/api/v1/quizzes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        languageCode: 'zh-CN',
        title: 'Unsupported TOEIC quiz',
        category: 'TOEIC',
        questions: [{ prompt: 'Choose.', options: ['A', 'B'], correctOption: 0 }],
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_QUIZ_LANGUAGE');
    expect(prismaMock.userLanguage.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.quiz.create).not.toHaveBeenCalled();
  });

  it('rejects reversed date ranges for study history', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    const response = await request(app)
      .get('/api/v1/languages/en/sessions?from=2025-02-02T00:00:00.000Z&to=2025-02-01T00:00:00.000Z')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(prismaMock.learningSession.findMany).not.toHaveBeenCalled();
  });

  it('reports password recovery as unavailable when no email provider is configured', async () => {
    const response = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'learner@example.com' });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('EMAIL_NOT_CONFIGURED');
  });

  it('rejects a refresh token that lost the atomic rotation race', async () => {
    const token = 'refresh-token-for-concurrency-test';
    const tokenHash = createHash('sha256').update(token).digest('hex');
    prismaMock.authSession.findUnique.mockResolvedValue({
      id: 'a2a116f6-50d2-48f1-b7b8-35cc64937c88',
      userId: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88',
      refreshTokenHash: tokenHash,
      sessionSecretHash: null,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    prismaMock.authSession.updateMany.mockResolvedValue({ count: 0 });

    const response = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `votoi_refresh=${token}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_SESSION');
    expect(prismaMock.authSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        refreshTokenHash: tokenHash,
        revokedAt: null,
      }),
    }));
  });

  it('sets Secure on refresh cookies by default in production', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    vi.stubEnv('FRONTEND_ORIGIN', 'https://learning.example.test');
    const previousCookieSecure = process.env.COOKIE_SECURE;
    process.env.NODE_ENV = 'production';
    delete process.env.COOKIE_SECURE;
    const token = 'existing-refresh-token';
    prismaMock.authSession.findUnique.mockResolvedValue({
      id: 'a2a116f6-50d2-48f1-b7b8-35cc64937c88',
      userId: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88',
      refreshTokenHash: createHash('sha256').update(token).digest('hex'),
      sessionSecretHash: null,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    prismaMock.authSession.updateMany.mockResolvedValue({ count: 1 });

    try {
      const response = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', `votoi_refresh=${token}`);

      expect(response.status).toBe(200);
      expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
      expect(response.headers['set-cookie'][0]).toContain('Secure');
    } finally {
      vi.unstubAllEnvs();
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
      if (previousCookieSecure === undefined) delete process.env.COOKIE_SECURE;
      else process.env.COOKIE_SECURE = previousCookieSecure;
    }
  });

  it('makes logout target the stable session when refresh overlaps it', async () => {
    const sessionId = 'a2a116f6-50d2-48f1-b7b8-35cc64937c88';
    const sessionSecret = 'a'.repeat(43);
    const token = `v1.${sessionId}.${sessionSecret}.${'b'.repeat(22)}`;
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const sessionSecretHash = createHash('sha256').update(sessionSecret).digest('hex');
    const session = {
      id: sessionId,
      userId: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88',
      refreshTokenHash: tokenHash,
      sessionSecretHash,
      previousRefreshTokenHashes: [] as string[],
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };
    prismaMock.authSession.findUnique.mockImplementation(async () => ({ ...session }));
    prismaMock.authSession.updateMany.mockImplementation(async ({ where, data }) => {
      if (where.refreshTokenHash === session.refreshTokenHash && !session.revokedAt) {
        if (data.previousRefreshTokenHashes) {
          session.previousRefreshTokenHashes.push(data.previousRefreshTokenHashes.push);
        }
        session.refreshTokenHash = data.refreshTokenHash;
        session.sessionSecretHash = data.sessionSecretHash;
        return { count: 1 };
      }
      if (where.id === sessionId && where.sessionSecretHash === session.sessionSecretHash && !session.revokedAt) {
        session.revokedAt = data.revokedAt;
        return { count: 1 };
      }
      return { count: 0 };
    });

    const [refresh, logout] = await Promise.all([
      request(app).post('/api/v1/auth/refresh').set('Cookie', `votoi_refresh=${token}`),
      request(app).post('/api/v1/auth/logout').set('Cookie', `votoi_refresh=${token}`),
    ]);

    expect(logout.status).toBe(204);
    expect([200, 401]).toContain(refresh.status);
    expect(prismaMock.authSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: sessionId, sessionSecretHash, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    }));
    expect(prismaMock.authSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: sessionId, refreshTokenHash: tokenHash, revokedAt: null }),
      data: expect.not.objectContaining({ previousRefreshTokenHashes: expect.anything() }),
    }));
    expect(session.revokedAt).toBeInstanceOf(Date);
    const nextToken = refresh.headers['set-cookie']?.[0]?.match(/votoi_refresh=([^;]+)/u)?.[1] ?? token;
    const afterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `votoi_refresh=${nextToken}`);
    expect(afterLogout.status).toBe(401);
  });

  it('lets logout find a legacy session after its cookie has rotated', async () => {
    const token = 'legacy-refresh-token-for-race';
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const session = {
      id: 'a2a116f6-50d2-48f1-b7b8-35cc64937c88',
      userId: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88',
      refreshTokenHash: tokenHash,
      sessionSecretHash: null,
      previousRefreshTokenHashes: [] as string[],
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };
    prismaMock.authSession.findUnique.mockImplementation(async () => ({ ...session }));
    prismaMock.authSession.updateMany.mockImplementation(async ({ where, data }) => {
      if (where.refreshTokenHash === session.refreshTokenHash && !session.revokedAt) {
        session.previousRefreshTokenHashes.push(data.previousRefreshTokenHashes.push);
        session.refreshTokenHash = data.refreshTokenHash;
        session.sessionSecretHash = data.sessionSecretHash;
        return { count: 1 };
      }
      const legacyHashes = where.OR?.[1]?.previousRefreshTokenHashes?.has;
      if ((where.OR?.[0]?.refreshTokenHash === session.refreshTokenHash || session.previousRefreshTokenHashes.includes(legacyHashes))
        && !session.revokedAt) {
        session.revokedAt = data.revokedAt;
        return { count: 1 };
      }
      return { count: 0 };
    });

    const refresh = await request(app).post('/api/v1/auth/refresh').set('Cookie', `votoi_refresh=${token}`);
    expect(refresh.status).toBe(200);
    const logout = await request(app).post('/api/v1/auth/logout').set('Cookie', `votoi_refresh=${token}`);

    expect(logout.status).toBe(204);
    expect(prismaMock.authSession.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: {
        OR: [
          { refreshTokenHash: tokenHash },
          { previousRefreshTokenHashes: { has: tokenHash } },
        ],
        revokedAt: null,
      },
    }));
    expect(session.revokedAt).toBeInstanceOf(Date);
  });

  it('calculates zoned day boundaries across daylight-saving transitions', () => {
    const start = startOfDayInTimeZone('2026-03-08', 'America/Los_Angeles');
    const nextStart = startOfDayInTimeZone(shiftDateKey('2026-03-08', 1), 'America/Los_Angeles');
    expect(start.toISOString()).toBe('2026-03-08T08:00:00.000Z');
    expect(nextStart.toISOString()).toBe('2026-03-09T07:00:00.000Z');
  });

  it('returns 404 for the retired assistant endpoint', async () => {
    const token = jwt.sign({ sub: 'c2a116f6-50d2-48f1-b7b8-35cc64937c88', sid: '00000000-0000-4000-8000-000000000080' }, process.env.JWT_ACCESS_SECRET!);
    prismaMock.userLanguage.findUnique.mockResolvedValue({ archivedAt: null });
    const response = await request(app)
      .post('/api/v1/assistant/languages/en/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ mode: 'explain', message: 'Explain this sentence.' });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
