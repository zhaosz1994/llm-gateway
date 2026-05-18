import { StreamPipeline } from '../protocol/streamPipeline.js';
import { formatError } from '../protocol/errorMapper.js';

const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

export class StreamHandler {
  constructor(config) {
    this.defaultTimeout = config.proxy.default_timeout_ms;
    this.maxRetries = config.proxy.max_retries;
    this.retryDelay = config.proxy.retry_delay_ms;
  }

  async _doProxy(url, headers, body, channel, requestId, logger) {
    let lastError = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (attempt > 0) {
        logger.info({ requestId, attempt, channel: channel.name }, 'retrying_request');
        await this._sleep(this.retryDelay * attempt);
      }

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), channel.timeout_ms || this.defaultTimeout);

        const isStream = body.stream === true;

        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeout);

        const responseHeaders = this._extractRateLimitHeaders(response);

        if (isStream && response.ok) {
          return { type: 'stream', response, requestId, responseHeaders };
        }

        const data = await response.json();

        if (!response.ok && RETRYABLE_STATUS_CODES.has(response.status) && attempt < this.maxRetries) {
          lastError = { status: response.status, data, responseHeaders };
          continue;
        }

        return {
          type: 'json',
          status: response.status,
          data,
          requestId,
          responseHeaders,
        };
      } catch (err) {
        lastError = err;
        if (err.name === 'AbortError') {
          logger.warn({ requestId, attempt, channel: channel.name }, 'request_timeout');
        }
      }
    }

    return {
      type: 'error',
      error: lastError,
      requestId,
    };
  }

  _extractRateLimitHeaders(response) {
    const headers = {};
    const rateLimitHeaders = [
      'x-ratelimit-limit',
      'x-ratelimit-remaining',
      'x-ratelimit-reset',
      'retry-after',
      'x-request-id',
    ];

    for (const header of rateLimitHeaders) {
      const value = response.headers.get(header);
      if (value) {
        headers[header] = value;
      }
    }

    return Object.keys(headers).length > 0 ? JSON.stringify(headers) : null;
  }

  async pipeStream(response, res, requestId, collector, requestModel, clientProtocol, upstreamProtocol, reasoningStrategy) {
    const cProtocol = clientProtocol || 'openai';
    const uProtocol = upstreamProtocol || 'openai';

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const pipeline = new StreamPipeline(uProtocol, cProtocol, reasoningStrategy, requestModel);
    pipeline.onContentDelta((text) => {
      collector.appendContent(requestId, text);
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let aborted = false;

    const onClose = () => { aborted = true; };
    res.on('close', onClose);

    try {
      while (!aborted) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        collector.appendResponse(requestId, chunk);

        const output = pipeline.processChunk(chunk);

        if (output && !res.writableEnded && !res.destroyed) {
          res.write(output);
        }
      }

      const remaining = pipeline.flush();
      if (remaining && !res.writableEnded && !res.destroyed) {
        res.write(remaining);
      }
    } catch (err) {
      if (!res.writableEnded && !res.destroyed) {
        const internalError = { type: 'api_error', message: err.message || 'stream_error' };
        const formatted = formatError(internalError, 500, cProtocol);

        if (cProtocol === 'anthropic') {
          res.write(`event: error\ndata: ${JSON.stringify(formatted)}\n\n`);
        } else {
          res.write(`data: ${JSON.stringify(formatted)}\n\n`);
        }
      }
    } finally {
      res.removeListener('close', onClose);
      if (!res.writableEnded && !res.destroyed) {
        if (cProtocol === 'openai') {
          res.write('data: [DONE]\n\n');
        }
        res.end();
      }
    }
  }

  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export class CircuitBreaker {
  constructor(failureThreshold = 5, resetTimeoutMs = 60000) {
    this.failures = new Map();
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
  }

  getState(channel) {
    const record = this.failures.get(channel);
    if (!record) return 'closed';

    if (record.state === 'open') {
      if (Date.now() - record.lastFailure > this.resetTimeoutMs) {
        record.state = 'half-open';
        return 'half-open';
      }
      return 'open';
    }
    return record.state;
  }

  recordFailure(channel) {
    const record = this.failures.get(channel) || { count: 0, state: 'closed', lastFailure: 0 };
    record.count++;
    record.lastFailure = Date.now();
    if (record.count >= this.failureThreshold) {
      record.state = 'open';
    }
    this.failures.set(channel, record);
  }

  recordSuccess(channel) {
    this.failures.delete(channel);
  }
}
