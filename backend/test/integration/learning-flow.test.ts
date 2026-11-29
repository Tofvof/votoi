import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { app } from '../../src/app.js';
import { prisma } from '../../src/db/prisma.js';

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const emails = [`learner-a-${suffix}@example.test`, `learner-b-${suffix}@example.test`];

afterAll(async () => {
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true },
  });
  await prisma.flashcard.deleteMany({
    where: { deck: { ownerId: { in: users.map(({ id }) => id) } } },
  });
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

describe('PostgreSQL learning workflow', () => {
  it('registers users, isolates vocabulary, persists reviews, quizzes, and sessions', async () => {
    const accounts: { token: string }[] = [];
    for (const [index, email] of emails.entries()) {
      const response = await request(app).post('/api/v1/auth/register').send({
        name: `Integration Learner ${index + 1}`,
        email,
        password: 'LocalIntegration9!Password',
        nativeLanguageCode: 'vi',
      });
      expect(response.status).toBe(201);
      expect(response.body.user.passwordHash).toBeUndefined();
      accounts.push({ token: response.body.accessToken as string });
    }

    const firstAccount = accounts[0];
    const secondAccount = accounts[1];
    if (!firstAccount || !secondAccount) throw new Error('Integration accounts were not created');
    const firstHeaders = { Authorization: `Bearer ${firstAccount.token}` };
    const secondHeaders = { Authorization: `Bearer ${secondAccount.token}` };
    const word = `猫-${suffix}`;
    const created = await request(app).post('/api/v1/vocabulary').set(firstHeaders).send({
      languageCode: 'en',
      word,
      meaning: 'integration check',
      meaningLanguageCode: 'vi',
      definition: 'Created by a PostgreSQL-backed integration test.',
      category: 'Integration',
      level: 'Beginner',
    });
    expect(created.status).toBe(201);
    expect(created.body.item.ownerId).toBeUndefined();
    expect(created.body.item.canEdit).toBe(true);
    const vocabularyId = created.body.item.id as string;

    const hiddenFromOtherUser = await request(app)
      .get(`/api/v1/vocabulary/${vocabularyId}?languageCode=en`)
      .set(secondHeaders);
    expect(hiddenFromOtherUser.status).toBe(404);

    const learned = await request(app)
      .patch(`/api/v1/vocabulary/${vocabularyId}/progress?languageCode=en`)
      .set(firstHeaders)
      .send({ isLearned: true, isFavorite: true });
    expect(learned.status).toBe(200);
    expect(learned.body.progress.isLearned).toBe(true);

    const deck = await request(app).post('/api/v1/languages/en/decks/from-vocabulary').set(firstHeaders);
    expect(deck.status).toBe(200);
    const due = await request(app).get('/api/v1/languages/en/flashcards/due').set(firstHeaders);
    const linkedCard = due.body.cards.find((card: { vocabularyItemId: string }) => card.vocabularyItemId === vocabularyId);
    expect(linkedCard).toBeDefined();
    const review = await request(app)
      .post(`/api/v1/flashcards/${linkedCard.id}/review`)
      .set(firstHeaders)
      .send({ languageCode: 'en', known: true, syncVocabulary: true, expectedReview: null });
    expect(review.status).toBe(200);
    expect(review.body.progress.repetitions).toBe(1);

    const repeatedReview = await request(app).post(`/api/v1/flashcards/${linkedCard.id}/review`).set(firstHeaders)
      .send({ languageCode: 'en', known: true, syncVocabulary: true, expectedReview: null });
    expect(repeatedReview.status).toBe(200);
    expect(repeatedReview.body.progress.repetitions).toBe(1);
    const quizList = await request(app).get('/api/v1/languages/en/quizzes').set(firstHeaders);
    const selectedQuiz = quizList.body.quizzes.find((quiz: { category: string }) => quiz.category !== 'TOEIC');
    expect(selectedQuiz).toBeDefined();
    const quiz = await request(app).get(`/api/v1/quizzes/${selectedQuiz.id}`).set(firstHeaders);
    const submission = {
      submissionId: randomUUID(),
      answers: quiz.body.quiz.questions.map((question: { id: string }) => ({ questionId: question.id, selectedOption: 0 })),
    };
    const submit = () => request(app).post(`/api/v1/quizzes/${selectedQuiz.id}/attempts`).set(firstHeaders).send(submission);
    const [attempt, retried] = await Promise.all([submit(), submit()]);
    expect(retried.status).toBe(201);
    expect(retried.body.attempt.id).toBe(submission.submissionId);
    const completed = await request(app).get('/api/v1/languages/en/sessions').set(firstHeaders);
    expect(completed.body.sessions.filter((s: {activity:string}) => s.activity === 'QUIZ')).toHaveLength(1);
    expect(attempt.status).toBe(201);
    expect(attempt.body.attempt.maxScore).toBeGreaterThan(0);

    const createdQuiz = await request(app).post('/api/v1/quizzes').set(firstHeaders).send({
      languageCode: 'en',
      title: 'Private integration quiz',
      category: 'Vocabulary',
      difficulty: 'Beginner',
      questions: [{ prompt: 'Which option is correct?', options: ['A', 'B'], correctOption: 1 }],
    });
    expect(createdQuiz.status).toBe(201);
    const privateQuiz = await request(app).get(`/api/v1/quizzes/${createdQuiz.body.quiz.id}`).set(secondHeaders);
    expect(privateQuiz.status).toBe(404);

    const session = await request(app).post('/api/v1/languages/en/sessions').set(firstHeaders).send({
      activity: 'QUIZ',
      durationSec: 120,
      score: 80,
    });
    expect(session.status).toBe(201);
    const history = await request(app).get('/api/v1/languages/en/sessions?limit=10').set(firstHeaders);
    expect(history.body.sessions.some((item: { id: string }) => item.id === session.body.session.id)).toBe(true);

    const secondUsersWords = await request(app)
      .get(`/api/v1/vocabulary?languageCode=en&search=${encodeURIComponent(word)}`)
      .set(secondHeaders);
    expect(secondUsersWords.status).toBe(200);
    expect(secondUsersWords.body.items).toHaveLength(0);

    const notFavorite = await request(app)
      .get(`/api/v1/vocabulary?languageCode=en&search=${encodeURIComponent(word)}&favorite=false`)
      .set(firstHeaders);
    expect(notFavorite.body.items).toHaveLength(0);
    const favorite = await request(app)
      .get(`/api/v1/vocabulary?languageCode=en&search=${encodeURIComponent(word)}&favorite=true`)
      .set(firstHeaders);
    expect(favorite.body.items).toHaveLength(1);
    expect(favorite.body.items[0].canEdit).toBe(true);
    expect(favorite.body.categories).toContain('Integration');

    const deleted = await request(app).delete(`/api/v1/vocabulary/${vocabularyId}`).set(firstHeaders);
    expect(deleted.status).toBe(204);
    const dueAfterDelete = await request(app).get('/api/v1/languages/en/flashcards/due').set(firstHeaders);
    expect(dueAfterDelete.body.cards.some((card: { vocabularyItemId: string }) => card.vocabularyItemId === vocabularyId)).toBe(false);
  });
});
