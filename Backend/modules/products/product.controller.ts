import { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../shared/errors/AppError';
import * as productService from './product.service';

const searchSchema = z.object({
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export async function searchHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw AppError.unauthorized();
  const { search, page, limit } = searchSchema.parse(req.query);

  const result = await productService.searchProducts({
    tenantId: req.auth.tenantId,
    search,
    page,
    limit,
  });

  res.json(result);
}
