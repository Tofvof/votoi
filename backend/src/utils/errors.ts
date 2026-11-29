import type { ErrorRequestHandler, RequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const asyncHandler = (handler: (req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { void handler(req, res).catch(next); };

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') {
    res.status(error.status).json({ error: { code: 'INVALID_BODY', message: 'Invalid request body', requestId: req.requestId } });
    return;
  }
  if (error instanceof AppError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message, details: error.details, requestId: req.requestId } });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: error.flatten(), requestId: req.requestId } });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      res.status(409).json({ error: { code: 'CONFLICT', message: 'A record with these details already exists', requestId: req.requestId } });
      return;
    }
    if (error.code === 'P2025') {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested record was not found', requestId: req.requestId } });
      return;
    }
    if (error.code === 'P2003') {
      res.status(409).json({ error: { code: 'RECORD_IN_USE', message: 'This record is referenced by other learning data', requestId: req.requestId } });
      return;
    }
  }
  console.error('Unhandled API error', {
    requestId: req.requestId,
    errorName: error instanceof Error ? error.name : 'UnknownError',
    prismaCode: error instanceof Prisma.PrismaClientKnownRequestError ? error.code : undefined,
  });
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred', requestId: req.requestId } });
};

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}
