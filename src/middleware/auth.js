import { createHash, timingSafeEqual } from 'crypto';
import { ApiKeyDao } from '../db/apiKeyDao.js';
import { toBeijingTime } from '../utils/time.js';

export function createAuthMiddleware(apiKeyDao) {
  return (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const xApiKey = req.headers['x-api-key'];

    let rawKey = null;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      rawKey = authHeader.slice(7);
    } else if (xApiKey) {
      rawKey = xApiKey;
    }

    if (!rawKey) {
      return res.status(401).json({
        error: {
          message: 'Missing or invalid Authorization header. Use: Bearer <API_KEY> or x-api-key header',
          type: 'authentication_error',
          param: null,
          code: null,
        }
      });
    }

    const keyHash = ApiKeyDao.hashKey(rawKey);
    const keyRecord = apiKeyDao.findByHash(keyHash);

    if (!keyRecord) {
      return res.status(401).json({
        error: {
          message: 'Invalid API key',
          type: 'authentication_error',
          param: null,
          code: 'invalid_api_key',
        }
      });
    }

    if (keyRecord.expires_at && keyRecord.expires_at < toBeijingTime(new Date())) {
      return res.status(401).json({
        error: {
          message: 'API key has expired',
          type: 'authentication_error',
          param: null,
          code: 'api_key_expired',
        }
      });
    }

    let allowedModels = ['*'];
    try {
      allowedModels = JSON.parse(keyRecord.allowed_models);
    } catch {
      allowedModels = ['*'];
    }

    req.apiKey = {
      id: keyRecord.id,
      name: keyRecord.name,
      rate_limit_rpm: keyRecord.rate_limit_rpm,
      rate_limit_tpm: keyRecord.rate_limit_tpm,
      allowed_models: allowedModels,
    };

    next();
  };
}

export function createAdminAuthMiddleware(config) {
  return (req, res, next) => {
    const adminSecret = req.headers['x-admin-secret'];
    if (!adminSecret) {
      return res.status(403).json({
        error: {
          message: 'Missing admin secret (X-Admin-Secret header)',
          type: 'authorization_error',
        }
      });
    }

    try {
      const a = Buffer.from(String(adminSecret));
      const b = Buffer.from(String(config.admin.secret));
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        return res.status(403).json({
          error: {
            message: 'Invalid admin secret',
            type: 'authorization_error',
          }
        });
      }
    } catch {
      return res.status(403).json({
        error: {
          message: 'Invalid admin secret',
          type: 'authorization_error',
        }
      });
    }

    if (config.admin.allowed_ips && config.admin.allowed_ips.length > 0) {
      const clientIp = req.ip || req.connection.remoteAddress;
      if (!config.admin.allowed_ips.includes(clientIp)) {
        return res.status(403).json({
          error: {
            message: 'Admin access denied from this IP',
            type: 'authorization_error',
          }
        });
      }
    }

    next();
  };
}
