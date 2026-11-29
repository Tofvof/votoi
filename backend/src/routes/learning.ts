import { Router } from 'express';
import { LearningActivity } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireEnrollment } from '../middleware/language.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { paginationMeta, paginationOffset, paginationQuerySchema } from '../utils/pagination.js';
import { pathParam } from '../utils/request.js';
import { dateKeyInTimeZone, isValidTimeZone, shiftDateKey, startOfDayInTimeZone } from '../utils/timezone.js';

export const learningRouter = Router();
const sessionQuerySchema = paginationQuerySchema.extend({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
}).refine((value) => !value.from || !value.to || new Date(value.from) <= new Date(value.to), {
  message: '"from" must be before or equal to "to"',
});

learningRouter.get('/languages/:languageCode/sessions', requireEnrollment(), asyncHandler(async (req, res) => {
  const query = sessionQuerySchema.parse(req.query);
  const where = {
    userId: req.userId!,
    languageCode: pathParam(req, 'languageCode'),
    ...(query.from || query.to ? {
      startedAt: {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      },
    } : {}),
  };
  const total = await prisma.learningSession.count({ where });
  const offset = paginationOffset(query.page, query.limit, total);
  const sessions = offset === null ? [] : await prisma.learningSession.findMany({
      where,
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      skip: offset,
      take: query.limit,
    });
  res.json({ sessions, pagination: paginationMeta(query.page, query.limit, total) });
}));

learningRouter.post('/languages/:languageCode/sessions', requireEnrollment(), validateBody(z.object({
  activity: z.nativeEnum(LearningActivity),
  startedAt: z.string().datetime().optional(),
  endedAt: z.string().datetime().optional(),
  durationSec: z.number().int().min(0).max(86400).default(0),
  score: z.number().min(0).max(100).optional(),
})), asyncHandler(async (req, res) => {
  const input = req.body as { activity: LearningActivity; startedAt?: string; endedAt?: string; durationSec: number; score?: number };
  const startedAt = input.startedAt ? new Date(input.startedAt) : new Date();
  const endedAt = input.endedAt ? new Date(input.endedAt) : null;
  if (endedAt && endedAt < startedAt) throw new AppError(400, 'INVALID_SESSION_TIME', 'Session end time must be after its start time');
  if (input.activity === 'TOEIC' && pathParam(req, 'languageCode') !== 'en') {
    throw new AppError(400, 'INVALID_ACTIVITY_LANGUAGE', 'TOEIC sessions are available for English only');
  }
  const session = await prisma.learningSession.create({
    data: {
      userId: req.userId!,
      languageCode: pathParam(req, 'languageCode'),
      activity: input.activity,
      startedAt,
      endedAt,
      durationSec: input.durationSec,
      score: input.score,
    },
  });
  res.status(201).json({ session });
}));

learningRouter.get('/languages/:languageCode/goals', requireEnrollment(), asyncHandler(async (req, res) => {
  const goals = await prisma.learningGoal.findMany({
    where: { userId: req.userId!, languageCode: pathParam(req, 'languageCode') },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ goals });
}));

learningRouter.post('/languages/:languageCode/goals', requireEnrollment(), validateBody(z.object({
  goalType: z.string().trim().min(1).max(50),
  targetValue: z.number().int().min(1).max(100000),
  cadence: z.enum(['daily', 'weekly', 'monthly']).default('daily'),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().nullable().optional(),
})), asyncHandler(async (req, res) => {
  const input = req.body as { goalType: string; targetValue: number; cadence: string; startsAt?: string; endsAt?: string | null };
  const goal = await prisma.learningGoal.create({
    data: {
      userId: req.userId!,
      languageCode: pathParam(req, 'languageCode'),
      goalType: input.goalType,
      targetValue: input.targetValue,
      cadence: input.cadence,
      startsAt: input.startsAt ? new Date(input.startsAt) : new Date(),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
    },
  });
  res.status(201).json({ goal });
}));

learningRouter.patch('/goals/:id', validateBody(z.object({
  targetValue: z.number().int().min(1).max(100000).optional(),
  cadence: z.enum(['daily', 'weekly', 'monthly']).optional(),
  endsAt: z.string().datetime().nullable().optional(),
}).refine((value) => Object.keys(value).length > 0)), asyncHandler(async (req, res) => {
  const goal = await prisma.learningGoal.findFirst({ where: { id: pathParam(req, 'id'), userId: req.userId! } });
  if (!goal) throw new AppError(404, 'GOAL_NOT_FOUND', 'Learning goal not found');
  const data = req.body as { targetValue?: number; cadence?: string; endsAt?: string | null };
  const updated = await prisma.learningGoal.update({
    where: { id: goal.id },
    data: { ...data, ...(data.endsAt !== undefined ? { endsAt: data.endsAt ? new Date(data.endsAt) : null } : {}) },
  });
  res.json({ goal: updated });
}));

learningRouter.get('/languages/:languageCode/statistics', requireEnrollment(), asyncHandler(async (req, res) => {
  const languageCode = pathParam(req, 'languageCode');
  const { timeZone } = z.object({
    timeZone: z.string().min(1).max(100).refine(isValidTimeZone, 'A valid IANA time zone is required').default('UTC'),
  }).parse(req.query);
  const now = new Date();
  const todayDate = dateKeyInTimeZone(now, timeZone);
  const todayStart = startOfDayInTimeZone(todayDate, timeZone);
  const tomorrowStart = startOfDayInTimeZone(shiftDateKey(todayDate, 1), timeZone);
  const weekStart = startOfDayInTimeZone(shiftDateKey(todayDate, -6), timeZone);
  const monthStart = startOfDayInTimeZone(`${todayDate.slice(0, 7)}-01`, timeZone);

  const [totalVocabularyLearned, totalLearnedToday, totalFavorites, monthlySessions, weeklySessions, todaySessions, sessionDates, quizSummary, recentAttempts, quizAttemptsToday] = await prisma.$transaction([
    prisma.vocabularyProgress.count({ where: { userId: req.userId!, languageCode, isLearned: true } }),
    prisma.vocabularyProgress.count({
      where: {
        userId: req.userId!,
        languageCode,
        isLearned: true,
        learnedAt: { gte: todayStart, lt: tomorrowStart },
      },
    }),
    prisma.vocabularyProgress.count({ where: { userId: req.userId!, languageCode, isFavorite: true } }),
    prisma.learningSession.aggregate({
      where: { userId: req.userId!, languageCode, startedAt: { gte: monthStart, lt: tomorrowStart } },
      _sum: { durationSec: true },
    }),
    prisma.learningSession.findMany({
      where: { userId: req.userId!, languageCode, startedAt: { gte: weekStart, lt: tomorrowStart } },
      select: { startedAt: true, durationSec: true },
      orderBy: { startedAt: 'asc' },
    }),
    prisma.learningSession.groupBy({
      by: ['activity'],
      where: { userId: req.userId!, languageCode, startedAt: { gte: todayStart, lt: tomorrowStart } },
      orderBy: { activity: 'asc' },
      _sum: { durationSec: true },
    }),
    prisma.$queryRaw<{ date: string }[]>`
      SELECT TO_CHAR(DATE(("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}), 'YYYY-MM-DD') AS date
      FROM "LearningSession"
      WHERE "userId" = ${req.userId!} AND "languageCode" = ${languageCode}
      GROUP BY DATE(("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone})
    `,
    prisma.$queryRaw<{ attemptCount: number; averageQuizPercent: number | null; bestToeicPercent: number | null }[]>`
      SELECT
        COUNT(*)::int AS "attemptCount",
        AVG(CASE WHEN attempt."maxScore" > 0
          THEN (attempt."score"::double precision / attempt."maxScore") * 100
          ELSE 0 END) AS "averageQuizPercent",
        MAX(CASE WHEN UPPER(quiz."category") = 'TOEIC' AND attempt."maxScore" > 0
          THEN (attempt."score"::double precision / attempt."maxScore") * 100
          ELSE NULL END) AS "bestToeicPercent"
      FROM "QuizAttempt" AS attempt
      INNER JOIN "Quiz" AS quiz
        ON quiz."id" = attempt."quizId" AND quiz."languageCode" = attempt."languageCode"
      WHERE attempt."userId" = ${req.userId!} AND attempt."languageCode" = ${languageCode}
    `,
    prisma.quizAttempt.findMany({
      where: { userId: req.userId!, languageCode },
      select: { score: true, maxScore: true, completedAt: true, quiz: { select: { category: true } } },
      orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
      take: 10,
    }),
    prisma.quizAttempt.count({
      where: { userId: req.userId!, languageCode, completedAt: { gte: todayStart, lt: tomorrowStart } },
    }),
  ]);
  const sessionsByDay = new Map<string, number>();
  for (const session of weeklySessions) {
    const key = dateKeyInTimeZone(session.startedAt, timeZone);
    sessionsByDay.set(key, (sessionsByDay.get(key) ?? 0) + session.durationSec);
  }
  const weeklyActivity = Array.from({ length: 7 }, (_, index) => {
    const key = shiftDateKey(dateKeyInTimeZone(weekStart, timeZone), index);
    return { date: key, minutes: Math.round((sessionsByDay.get(key) ?? 0) / 60) };
  });
  const activeDates = new Set(sessionDates.map(({ date }) => date));
  let streakDays = 0;
  let cursorDate = activeDates.has(todayDate) ? todayDate : shiftDateKey(todayDate, -1);
  while (activeDates.has(cursorDate)) {
    streakDays += 1;
    cursorDate = shiftDateKey(cursorDate, -1);
  }
  let bestStreakDays = 0;
  let currentStreak = 0;
  let previousActiveDate: string | null = null;
  for (const date of Array.from(activeDates).sort()) {
    const previous = previousActiveDate ? Date.parse(`${previousActiveDate}T00:00:00.000Z`) : null;
    const current = Date.parse(`${date}T00:00:00.000Z`);
    currentStreak = previous !== null && current - previous === 86400000 ? currentStreak + 1 : 1;
    bestStreakDays = Math.max(bestStreakDays, currentStreak);
    previousActiveDate = date;
  }
  const quizStats = quizSummary[0];
  const studySecondsToday = todaySessions.reduce((total, session) => total + (session._sum?.durationSec ?? 0), 0);
  res.json({
    statistics: {
      languageCode,
      vocabularyLearned: totalVocabularyLearned,
      favoriteWords: totalFavorites,
      studyMinutesThisMonth: Math.round((monthlySessions._sum.durationSec ?? 0) / 60),
      studyMinutesToday: Math.round(studySecondsToday / 60),
      wordsLearnedToday: totalLearnedToday,
      todayDate,
      quizCompletedToday: quizAttemptsToday > 0 || todaySessions.some((session) => session.activity === 'TOEIC'),
      streakDays,
      bestStreakDays,
      weeklyActivity,
      quizAttempts: quizStats?.attemptCount ?? 0,
      averageQuizPercent: quizStats?.averageQuizPercent === null || quizStats?.averageQuizPercent === undefined
        ? null
        : Math.round(quizStats.averageQuizPercent),
      bestToeicPercent: quizStats?.bestToeicPercent === null || quizStats?.bestToeicPercent === undefined
        ? null
        : Math.round(quizStats.bestToeicPercent),
      recentQuizAttempts: recentAttempts,
    },
  });
}));
