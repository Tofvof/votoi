import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { validateBody } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { paginationMeta, paginationOffset, paginationQuerySchema } from '../utils/pagination.js';
import { pathParam } from '../utils/request.js';

export const notificationRouter = Router();
notificationRouter.get('/notifications', asyncHandler(async (req, res) => {
  const query = paginationQuerySchema.extend({
    unread: z.enum(['true', 'false']).optional(),
  }).parse(req.query);
  const where = {
    userId: req.userId!,
    ...(query.unread === 'true' ? { readAt: null } : {}),
    ...(query.unread === 'false' ? { readAt: { not: null } } : {}),
  };
  const total = await prisma.notification.count({ where });
  const offset = paginationOffset(query.page, query.limit, total);
  const notifications = offset === null ? [] : await prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: offset,
      take: query.limit,
    });
  res.json({ notifications, pagination: paginationMeta(query.page, query.limit, total) });
}));

notificationRouter.patch('/notifications/:id/read', asyncHandler(async (req, res) => {
  const result = await prisma.notification.updateMany({
    where: { id: pathParam(req, 'id'), userId: req.userId! },
    data: { readAt: new Date() },
  });
  if (!result.count) throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
  res.status(204).end();
}));

notificationRouter.patch('/notifications/read-all', asyncHandler(async (req, res) => {
  const result = await prisma.notification.updateMany({
    where: { userId: req.userId!, readAt: null },
    data: { readAt: new Date() },
  });
  res.json({ updated: result.count });
}));

notificationRouter.get('/notification-preferences', asyncHandler(async (req, res) => {
  const preferences = await prisma.notificationPreference.findUnique({ where: { userId: req.userId! } });
  if (!preferences) throw new AppError(404, 'PREFERENCES_NOT_FOUND', 'Notification preferences not found');
  res.json({ preferences });
}));

notificationRouter.patch('/notification-preferences', validateBody(z.object({
  learningReminders: z.boolean().optional(),
  dailyGoals: z.boolean().optional(),
  weeklyReports: z.boolean().optional(),
  achievements: z.boolean().optional(),
  email: z.boolean().optional(),
  reminderTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
}).refine((value) => Object.keys(value).length > 0)), asyncHandler(async (req, res) => {
  const preferences = await prisma.notificationPreference.update({
    where: { userId: req.userId! },
    data: req.body,
  });
  res.json({ preferences });
}));
