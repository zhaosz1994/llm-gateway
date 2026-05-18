import express from 'express';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import yaml from 'js-yaml';
import pino from 'pino';

import { initDatabase } from './db/init.js';
import { ChannelDao } from './db/channelDao.js';
import { ApiKeyDao } from './db/apiKeyDao.js';
import { LogDao } from './db/logDao.js';

import { createAuthMiddleware } from './middleware/auth.js';
import { RateLimiter, createRateLimitMiddleware } from './middleware/rateLimit.js';
import { createRequestLoggerMiddleware } from './middleware/requestLogger.js';

import { RouterEngine } from './router/routerEngine.js';
import { ChannelPool } from './proxy/channelPool.js';

import { MetricsCollector } from './metrics/collector.js';
import { Aggregator } from './metrics/aggregator.js';

import { createChatHandler } from './api/v1/chat.js';
import { createAnthropicChatHandler } from './api/v1/messages.js';
import { createModelsHandler } from './api/v1/models.js';
import { createChannelsRouter } from './api/admin/channels.js';
import { createKeysRouter } from './api/admin/keys.js';
import { createLogsRouter } from './api/admin/logs.js';
import { createStatsRouter } from './api/admin/stats.js';

import { registerAdapter } from './protocol/adapterRegistry.js';
import { openaiAdapter } from './protocol/adapters/openai/index.js';
import { anthropicAdapter } from './protocol/adapters/anthropic/index.js';

registerAdapter(openaiAdapter);
registerAdapter(anthropicAdapter);

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadConfig() {
  const configPath = resolve(__dirname, '..', 'config.yaml');
  const raw = readFileSync(configPath, 'utf-8');
  return yaml.load(raw, { schema: yaml.SAFE_SCHEMA });
}

export function createServer() {
  const config = loadConfig();

  const logger = pino({
    level: config.logging.level || 'info',
    transport: process.env.NODE_ENV !== 'production'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
  });

  const db = initDatabase(config);

  const channelDao = new ChannelDao(db);
  const apiKeyDao = new ApiKeyDao(db);
  const logDao = new LogDao(db);

  const channelPool = new ChannelPool(channelDao);
  const routerEngine = new RouterEngine(config, channelPool);
  const rateLimiter = new RateLimiter();
  const collector = new MetricsCollector(logDao, logger);
  const aggregator = new Aggregator(db, logDao, config, logger);

  const deps = { channelDao, apiKeyDao, logDao, channelPool, routerEngine, collector, logger, config };

  const app = express();

  app.set('trust proxy', config.server.trust_proxy || false);

  app.use(express.json({ limit: '10mb' }));

  if (config.cors?.enabled) {
    app.use((req, res, next) => {
      const origins = config.cors.origins || ['*'];
      const origin = req.headers.origin;
      if (origins.includes('*') || (origin && origins.includes(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origins.includes('*') ? '*' : origin);
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Secret, x-api-key, anthropic-version');
      res.setHeader('Access-Control-Max-Age', '86400');
      if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
      }
      next();
    });
  }

  const dashboardPath = resolve(__dirname, '..', 'dashboard');
  app.use('/dashboard', express.static(dashboardPath));
  app.get('/', (req, res) => res.redirect('/dashboard/'));

  const authMiddleware = createAuthMiddleware(apiKeyDao);
  const rateLimitMiddleware = createRateLimitMiddleware(rateLimiter, config);
  const requestLoggerMiddleware = createRequestLoggerMiddleware(logger);

  app.use('/v1/*', authMiddleware, rateLimitMiddleware, requestLoggerMiddleware);

  app.post('/v1/chat/completions', createChatHandler(deps));
  app.post('/v1/messages', createAnthropicChatHandler(deps));
  app.get('/v1/models', createModelsHandler(deps));

  const channelsRouter = createChannelsRouter(deps);
  app.get('/admin/channels', channelsRouter);
  app.get('/admin/channels/health', channelsRouter);
  app.post('/admin/channels', channelsRouter);
  app.put('/admin/channels/:id', channelsRouter);
  app.delete('/admin/channels/:id', channelsRouter);
  app.patch('/admin/channels/:id/toggle', channelsRouter);
  app.post('/admin/channels/test', channelsRouter);
  app.post('/admin/channels/models', channelsRouter);

  const keysRouter = createKeysRouter(deps);
  app.get('/admin/keys', keysRouter);
  app.post('/admin/keys', keysRouter);
  app.delete('/admin/keys/:id', keysRouter);
  app.patch('/admin/keys/:id/rate', keysRouter);
  app.patch('/admin/keys/:id/toggle', keysRouter);

  const logsRouter = createLogsRouter(deps);
  app.get('/admin/logs', logsRouter);
  app.get('/admin/logs/:id', logsRouter);
  app.get('/admin/stats*', createStatsRouter(deps));

  app.use((err, req, res, _next) => {
    logger.error({ err, path: req.path }, 'unhandled_error');
    res.status(500).json({
      error: {
        message: 'Internal server error',
        type: 'internal_error',
      }
    });
  });

  aggregator.start();

  let server = null;

  const shutdown = () => {
    logger.info('shutting_down');
    aggregator.stop();
    rateLimiter.stop();
    const forceTimer = setTimeout(() => process.exit(1), 10000);
    if (server) {
      server.close(() => {
        clearTimeout(forceTimer);
        db.close();
        process.exit(0);
      });
    } else {
      clearTimeout(forceTimer);
      db.close();
      process.exit(0);
    }
  };

  const listen = (port, host, callback) => {
    server = app.listen(port, host, callback);
    return server;
  };

  return { app, config, logger, shutdown, listen };
}
