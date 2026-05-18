import { v4 as uuidv4 } from 'uuid';

export function createRequestLoggerMiddleware(logger) {
  return (req, res, next) => {
    req.requestId = uuidv4();
    req.startTime = Date.now();

    logger.info({
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      apiKeyId: req.apiKey?.id || null,
      model: req.body?.model || null,
      stream: req.body?.stream === true,
      clientIp: req.ip,
    }, 'request_received');

    next();
  };
}
