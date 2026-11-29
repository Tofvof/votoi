import type { Request } from 'express';
import { AppError } from './errors.js';

export function pathParam(req: Request, name: string): string {
  const value = req.params[name];
  if (!value) throw new AppError(400, 'INVALID_PATH', `Missing ${name} path parameter`);
  return value;
}
