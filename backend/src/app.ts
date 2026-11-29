import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { getConfig } from './config/env.js';
import { requestId } from './middleware/requestId.js';
import { asyncHandler, errorHandler } from './utils/errors.js';
import { requireAuth } from './middleware/auth.js';
import { prisma } from './db/prisma.js';
import { authRouter } from './routes/auth.js';
import { userRouter } from './routes/users.js';
import { languageRouter } from './routes/languages.js';
import { dictionaryRouter } from './routes/dictionary.js';
import { vocabularyRouter } from './routes/vocabulary.js';
import { flashcardRouter } from './routes/flashcards.js';
import { quizRouter } from './routes/quizzes.js';
import { learningRouter } from './routes/learning.js';
import { notificationRouter } from './routes/notifications.js';


export const app = express();
const config = getConfig();

app.disable('x-powered-by');
app.set('trust proxy', config.TRUST_PROXY_HOPS);
app.use(helmet());
app.use(cors({ origin: config.FRONTEND_ORIGIN, credentials: true }));
app.use(requestId);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/healthz', asyncHandler(async (_req, res) => {
  await prisma.$queryRaw`SELECT s."sessionSecretHash", s."previousRefreshTokenHashes", v."learnedAt" FROM "AuthSession" s CROSS JOIN "VocabularyProgress" v LIMIT 0`;
  res.status(200).json({ status: 'ok' });
}));
app.use(['/api/v1/auth/login', '/api/v1/auth/register'], rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false }));
app.use('/api/v1/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }), authRouter);
app.use('/api/v1/dictionary', rateLimit({ windowMs: 60000, limit: 120 }), dictionaryRouter);
app.use('/api/v1', requireAuth);
app.use('/api/v1', (req, res, next) => {
  const code = /^\/languages\/([^/]+)\//.exec(req.path)?.[1] ?? req.query.languageCode ?? req.body?.languageCode ?? req.body?.activeLanguageCode;
  if (code && !['en', 'zh-CN'].includes(code)) {
    res.status(400).json({ error: { code: 'UNSUPPORTED_LANGUAGE', message: 'Choose English or Simplified Chinese' } });
    return;
  }
  next();
});
app.use('/api/v1/users', userRouter);
app.use('/api/v1/languages', languageRouter);
app.use('/api/v1/vocabulary', vocabularyRouter);
app.use('/api/v1', flashcardRouter);
app.use('/api/v1', quizRouter);
app.use('/api/v1', learningRouter);
app.use('/api/v1', notificationRouter);

if (config.NODE_ENV === 'production' || process.env.FRONTEND_DIST) {
  const assets = path.resolve(process.env.FRONTEND_DIST ?? '../frontend/dist');
  app.use(express.static(assets));
  app.get(/^(?!\/api(?:\/|$)).*/, (req, res, next) => {
    if (!req.accepts('html') || path.extname(req.path)) return next();
    res.sendFile(path.join(assets, 'index.html'));
  });
}
app.use((_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }));
app.use(errorHandler);
