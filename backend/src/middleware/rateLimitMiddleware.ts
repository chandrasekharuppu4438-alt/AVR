import { NextFunction, Request, Response } from 'express';
import { AuthenticatedRequest } from './authMiddleware.js';
import { ApiError } from './errorHandler.js';

interface WindowBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
}

export interface RateLimitStore {
  consume(key: string, windowMs: number, maxRequests: number): Promise<RateLimitDecision> | RateLimitDecision;
}

/**
 * Bounded single-instance store (default for local/dev and single-container deployments).
 * Multi-instance production deployments should inject a shared Redis/Memorystore `RateLimitStore`.
 */
export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, WindowBucket>();

  consume(key: string, windowMs: number, maxRequests: number): RateLimitDecision {
    const now = Date.now();
    if (this.buckets.size > 10_000) {
      for (const [bKey, bVal] of this.buckets.entries()) {
        if (now >= bVal.resetAt) this.buckets.delete(bKey);
      }
    }

    const existing = this.buckets.get(key);
    if (!existing || now >= existing.resetAt) {
      const resetAt = now + windowMs;
      this.buckets.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        limit: maxRequests,
        remaining: Math.max(0, maxRequests - 1),
        resetAtMs: resetAt,
      };
    }

    if (existing.count >= maxRequests) {
      return {
        allowed: false,
        limit: maxRequests,
        remaining: 0,
        resetAtMs: existing.resetAt,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - existing.count),
      resetAtMs: existing.resetAt,
    };
  }
}

/**
 * Per-UID (when authenticated) or per-IP sliding-window rate limiter.
 * Supports pluggable `RateLimitStore` for multi-instance Redis/WAF readiness.
 */
export function createRateLimitMiddleware(options: {
  windowMs: number;
  maxRequests: number;
  store?: RateLimitStore;
}) {
  const store = options.store ?? new InMemoryRateLimitStore();

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const uid = (req as AuthenticatedRequest).authUser?.uid;
    const key = uid ? `uid:${uid}` : `ip:${req.ip || 'unknown'}`;

    try {
      const decision = await store.consume(key, options.windowMs, options.maxRequests);
      res.setHeader('X-RateLimit-Limit', String(decision.limit));
      res.setHeader('X-RateLimit-Remaining', String(decision.remaining));

      if (!decision.allowed) {
        next(
          new ApiError(
            429,
            'RATE_LIMITED',
            'Too many requests. Please wait before retrying.'
          )
        );
        return;
      }
      next();
    } catch {
      // Fail-closed for sensitive operations if rate-limit store fails unexpectedly
      next(new ApiError(500, 'INTERNAL_ERROR', 'Rate limiter verification failed.'));
    }
  };
}
