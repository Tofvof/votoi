import { z } from 'zod';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).safe().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export function paginationMeta(page: number, limit: number, total: number) {
  return {
    page,
    limit,
    total,
    pageCount: Math.ceil(total / limit),
  };
}

export function paginationOffset(page: number, limit: number, total: number): number | null {
  const pageCount = Math.ceil(total / limit);
  return page > pageCount ? null : (page - 1) * limit;
}
