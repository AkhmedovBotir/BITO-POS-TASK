import { Request, Response } from 'express';
import { z } from 'zod';
import * as authService from './auth.service';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const { email, password } = loginSchema.parse(req.body);
  const result = await authService.login(email, password);
  res.json(result);
}

export function meHandler(req: Request, res: Response): void {
  // req.auth is guaranteed by the authenticate middleware on this route.
  res.json({ auth: req.auth });
}
