import { AuthContext } from './auth';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Trusted auth context, present only after `authenticate` middleware runs. */
      auth?: AuthContext;
      /** Raw request body buffer, captured for webhook HMAC verification. */
      rawBody?: Buffer;
    }
  }
}

export {};
