import { NextFunction, Request, Response } from 'express';

/**
 * Structured request logger that NEVER logs Authorization headers, bearer tokens,
 * cookies, emails, phone numbers, or request bodies.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startedAt = Date.now();
  res.on('finish', () => {
    const correlationId = (res.locals.correlationId as string | undefined) ?? 'corr_unknown';
    const durationMs = Date.now() - startedAt;
    if (process.env.NODE_ENV !== 'test') {
      console.info(
        JSON.stringify({
          level: 'info',
          correlationId,
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          durationMs,
        })
      );
    }
  });

  next();
}
