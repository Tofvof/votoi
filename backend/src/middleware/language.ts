import type { RequestHandler } from 'express';
import { prisma } from '../db/prisma.js';
import { AppError } from '../utils/errors.js';
import { pathParam } from '../utils/request.js';

export function requireEnrollment(paramName = 'languageCode'): RequestHandler {
  return (req, _res, next) => {
    const languageCode = pathParam(req, paramName);
    void prisma.userLanguage.findUnique({
      where: { userId_languageCode: { userId: req.userId!, languageCode } },
    }).then((enrollment) => {
      if (!enrollment || enrollment.archivedAt) {
        next(new AppError(403, 'LANGUAGE_NOT_ENROLLED', 'Enroll in this learning language before accessing its progress'));
        return;
      }
      next();
    }).catch(next);
  };
}
