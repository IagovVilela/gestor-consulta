import { Injectable, NestMiddleware, HttpException, HttpStatus } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

const hits = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX = 20;

@Injectable()
export class LoginRateLimitMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    if (req.method !== 'POST' || !req.path.includes('/auth/login')) {
      return next();
    }
    const key = `${req.ip}:${(req.body?.email || '').toLowerCase()}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt < now) {
      hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
      return next();
    }
    entry.count += 1;
    if (entry.count > MAX) {
      throw new HttpException(
        'Rate limit excedido. Tente novamente em breve.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return next();
  }
}
