import { Router } from 'express';
import { QuizDifficulty } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireEnrollment } from '../middleware/language.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { paginationMeta, paginationOffset, paginationQuerySchema } from '../utils/pagination.js';
import { pathParam } from '../utils/request.js';

export const quizRouter = Router();
const createQuestionSchema = z.object({
  prompt: z.string().trim().min(1).max(2000),
  options: z.array(z.string().trim().min(1).max(500)).min(2).max(8),
  correctOption: z.number().int().min(0).max(7),
  explanation: z.string().trim().max(2000).nullable().optional(),
  points: z.number().int().min(1).max(100).default(1),
}).refine((question) => question.correctOption < question.options.length, {
  path: ['correctOption'],
  message: 'The correct answer must match one of the provided options',
});

const createQuizSchema = z.object({
  languageCode: z.string().min(2).max(10),
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().max(1000).nullable().optional(),
  category: z.string().trim().min(1).max(80),
  difficulty: z.nativeEnum(QuizDifficulty).default(QuizDifficulty.Beginner),
  questions: z.array(createQuestionSchema).min(1).max(100),
});

quizRouter.get('/languages/:languageCode/quizzes', requireEnrollment(), asyncHandler(async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const difficulty = typeof req.query.difficulty === 'string' && Object.values(QuizDifficulty).includes(req.query.difficulty as QuizDifficulty)
    ? req.query.difficulty as QuizDifficulty
    : undefined;
  const quizzes = await prisma.quiz.findMany({
    where: {
      languageCode: pathParam(req, 'languageCode'),
      OR: [{ isPublished: true, ownerId: null }, { ownerId: req.userId! }],
      ...(category ? { category } : {}),
      ...(difficulty ? { difficulty } : {}),
    },
    select: {
      id: true,
      languageCode: true,
      title: true,
      description: true,
      category: true,
      difficulty: true,
      _count: { select: { questions: true } },
    },
    orderBy: [{ category: 'asc' }, { title: 'asc' }],
  });
  res.json({ quizzes });
}));

quizRouter.post('/quizzes', validateBody(createQuizSchema), asyncHandler(async (req, res) => {
  const input = req.body as z.infer<typeof createQuizSchema>;
  if (input.category.toLocaleUpperCase() === 'TOEIC' && input.languageCode !== 'en') {
    throw new AppError(400, 'INVALID_QUIZ_LANGUAGE', 'TOEIC practice is available for English only');
  }
  await assertQuizEnrollment(req.userId!, input.languageCode);
  const quiz = await prisma.quiz.create({
    data: {
      languageCode: input.languageCode,
      ownerId: req.userId!,
      title: input.title,
      description: input.description,
      category: input.category,
      difficulty: input.difficulty,
      isPublished: false,
      questions: {
        create: input.questions.map((question, sortOrder) => ({
          ...question,
          sortOrder,
        })),
      },
    },
    include: { questions: { orderBy: { sortOrder: 'asc' } } },
  });
  res.status(201).json({ quiz });
}));

quizRouter.get('/quizzes/:id', asyncHandler(async (req, res) => {
  const quiz = await prisma.quiz.findFirst({
    where: { id: pathParam(req, 'id'), OR: [{ isPublished: true, ownerId: null }, { ownerId: req.userId! }] },
    include: { questions: { orderBy: { sortOrder: 'asc' }, select: { id: true, prompt: true, options: true, sortOrder: true, points: true } } },
  });
  if (!quiz) throw new AppError(404, 'QUIZ_NOT_FOUND', 'Quiz not found');
  await assertQuizEnrollment(req.userId!, quiz.languageCode);
  res.json({ quiz });
}));

quizRouter.post('/quizzes/:id/attempts', validateBody(z.object({
  answers: z.array(z.object({
    questionId: z.string().uuid(),
    selectedOption: z.number().int().min(0).max(100).nullable(),
  })).min(1).max(200),
  submissionId: z.string().uuid().optional(),
  startedAt: z.string().datetime().optional(),
})), asyncHandler(async (req, res) => {
  const input = req.body as { answers: { questionId: string; selectedOption: number }[]; startedAt?: string; submissionId?: string };
  const quiz = await prisma.quiz.findFirst({
    where: { id: pathParam(req, 'id'), OR: [{ isPublished: true, ownerId: null }, { ownerId: req.userId! }] },
    include: { questions: { orderBy: { sortOrder: 'asc' } } },
  });
  if (!quiz) throw new AppError(404, 'QUIZ_NOT_FOUND', 'Quiz not found');
  await assertQuizEnrollment(req.userId!, quiz.languageCode);
  const questionIds = new Set(quiz.questions.map(({ id }) => id));
  if (input.answers.length !== quiz.questions.length || input.answers.some(({ questionId }) => !questionIds.has(questionId))) {
    throw new AppError(400, 'INCOMPLETE_ANSWERS', 'Provide exactly one answer for every question in this quiz');
  }
  if (new Set(input.answers.map(({ questionId }) => questionId)).size !== input.answers.length) {
    throw new AppError(400, 'DUPLICATE_ANSWERS', 'Each quiz question can only be answered once');
  }
  for (const answer of input.answers) {
    const question = quiz.questions.find(({ id }) => id === answer.questionId)!;
    if (answer.selectedOption !== null && answer.selectedOption >= question.options.length) {
      throw new AppError(400, 'INVALID_ANSWER', 'A selected option is outside the available choices');
    }
  }
  if (quiz.category.toLocaleUpperCase() === 'TOEIC' && quiz.languageCode !== 'en') {
    throw new AppError(400, 'INVALID_QUIZ_LANGUAGE', 'TOEIC practice is available for English only');
  }
  const answerRows = input.answers.map((answer) => {
    const question = quiz.questions.find(({ id }) => id === answer.questionId)!;
    return { questionId: question.id, selectedOption: answer.selectedOption, isCorrect: answer.selectedOption === question.correctOption, points: question.points };
  });
  const maxScore = quiz.questions.reduce((total, question) => total + question.points, 0);
  const score = answerRows.reduce((total, answer) => total + (answer.isCorrect ? answer.points : 0), 0);
  const completedAt = new Date();
  const include = {
      answers: {
        include: { question: { select: { id: true, prompt: true, options: true, correctOption: true, explanation: true } } },
      },
    } as const;
  const attempt = await prisma.$transaction(async tx => {
    if (input.submissionId) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.submissionId}))`;
      const prior = await tx.quizAttempt.findUnique({where:{id:input.submissionId}, include});
      if (prior) {
        if (prior.userId !== req.userId || prior.quizId !== quiz.id) throw new AppError(409, 'SUBMISSION_CONFLICT', 'Choose a new submission ID');
        return prior;
      }
    }
    const saved = await tx.quizAttempt.create({
    data: {
      id: input.submissionId,
      userId: req.userId!,
      quizId: quiz.id,
      languageCode: quiz.languageCode,
      score,
      maxScore,
      startedAt: input.startedAt ? new Date(input.startedAt) : completedAt,
      completedAt,
      answers: {
        create: answerRows.map((answer) => ({
          selectedOption: answer.selectedOption,
          isCorrect: answer.isCorrect,
          question: { connect: { id_languageCode: { id: answer.questionId, languageCode: quiz.languageCode } } },
        })),
      },
    },
    include,
    });
    if (input.submissionId) {
      const durationSec = Math.min(86400, Math.max(0, Math.round((completedAt.getTime() - saved.startedAt.getTime()) / 1000)));
      await tx.learningSession.create({data:{
        userId: req.userId!, languageCode: quiz.languageCode, activity: 'QUIZ',
        startedAt: saved.startedAt, endedAt: completedAt, durationSec, score: maxScore ? Math.round(score / maxScore * 100) : 0,
      }});
    }
    return saved;
  });
  res.status(201).json({ attempt });
}));

quizRouter.get('/languages/:languageCode/quiz-attempts', requireEnrollment(), asyncHandler(async (req, res) => {
  const query = paginationQuerySchema.parse(req.query);
  const where = { userId: req.userId!, languageCode: pathParam(req, 'languageCode') };
  const total = await prisma.quizAttempt.count({ where });
  const offset = paginationOffset(query.page, query.limit, total);
  const attempts = offset === null ? [] : await prisma.quizAttempt.findMany({
      where,
      include: { quiz: { select: { id: true, title: true, category: true, difficulty: true } } },
      orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
      skip: offset,
      take: query.limit,
    });
  res.json({ attempts, pagination: paginationMeta(query.page, query.limit, total) });
}));

async function assertQuizEnrollment(userId: string, languageCode: string) {
  const enrollment = await prisma.userLanguage.findUnique({
    where: { userId_languageCode: { userId, languageCode } },
  });
  if (!enrollment || enrollment.archivedAt) throw new AppError(403, 'LANGUAGE_NOT_ENROLLED', 'Enroll in this learning language before accessing its quizzes');
}
