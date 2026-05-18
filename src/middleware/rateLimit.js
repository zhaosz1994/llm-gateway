export class RateLimiter {
  constructor() {
    this.windows = new Map();
    this._cleanupInterval = setInterval(() => this.cleanup(), 60000);
  }

  check(keyId, limit, windowMs) {
    const now = Date.now();
    const record = this.windows.get(keyId) || { timestamps: [] };

    record.timestamps = record.timestamps.filter(t => now - t < windowMs);

    if (record.timestamps.length >= limit) {
      const retryAfterMs = record.timestamps[0] + windowMs - now;
      return { allowed: false, retryAfterMs: Math.max(retryAfterMs, 0) };
    }

    record.timestamps.push(now);
    this.windows.set(keyId, record);
    return { allowed: true };
  }

  cleanup() {
    const now = Date.now();
    for (const [keyId, record] of this.windows) {
      record.timestamps = record.timestamps.filter(t => now - t < 60000);
      if (record.timestamps.length === 0) {
        this.windows.delete(keyId);
      }
    }
  }

  stop() {
    clearInterval(this._cleanupInterval);
  }
}

export function createRateLimitMiddleware(rateLimiter, config) {
  return (req, res, next) => {
    if (!config.rate_limit.enabled || !req.apiKey) {
      return next();
    }

    const keyId = req.apiKey.id;
    const rpm = req.apiKey.rate_limit_rpm || config.rate_limit.default_rpm;

    const rpmResult = rateLimiter.check(keyId, rpm, 60000);
    if (!rpmResult.allowed) {
      res.set('Retry-After', Math.ceil(rpmResult.retryAfterMs / 1000));
      return res.status(429).json({
        error: {
          message: 'Rate limit exceeded (RPM)',
          type: 'rate_limit_error',
          retry_after_ms: rpmResult.retryAfterMs,
        }
      });
    }

    next();
  };
}
