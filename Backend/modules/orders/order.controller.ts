import { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../shared/errors/AppError';
import * as orderService from './order.service';

const placeOrderSchema = z.object({
  // We trust ONLY productId + quantity from the client. Price/stock are re-derived server-side.
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1),
      }),
    )
    .min(1, 'Cart must contain at least one item'),
});

export async function placeOrderHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw AppError.unauthorized();
  const { items } = placeOrderSchema.parse(req.body);

  const order = await orderService.placeOrder({
    tenantId: req.auth.tenantId,
    cashierId: req.auth.userId,
    items,
  });

  res.status(201).json(order.toJSON());
}

export async function getOrderHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw AppError.unauthorized();
  const order = await orderService.getOrderForTenant(req.auth.tenantId, req.params.id);
  res.json(order.toJSON());
}
