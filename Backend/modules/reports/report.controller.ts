import { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../shared/errors/AppError';
import * as reportService from './report.service';

const reportQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export async function salesReportHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw AppError.unauthorized();
  const { from, to } = reportQuerySchema.parse(req.query);

  const report = await reportService.getSalesReport({
    tenantId: req.auth.tenantId,
    from,
    to,
  });

  res.json(report);
}
