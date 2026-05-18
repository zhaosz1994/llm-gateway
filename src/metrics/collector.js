import { TokenCounter } from './tokenCounter.js';

export class MetricsCollector {
  constructor(logDao, logger) {
    this.dao = logDao;
    this.logger = logger;
    this._pendingContent = new Map();
    this._pendingResponse = new Map();
    this._cleanupInterval = setInterval(() => this._cleanup(), 300000);
  }

  appendContent(requestId, delta) {
    const existing = this._pendingContent.get(requestId) || '';
    this._pendingContent.set(requestId, existing + delta);
  }

  appendResponse(requestId, chunk) {
    const existing = this._pendingResponse.get(requestId) || '';
    this._pendingResponse.set(requestId, existing + chunk);
  }

  record(logEntry) {
    const enriched = { ...logEntry };

    if (enriched.is_stream) {
      if (!enriched.completion_tokens) {
        const content = this._pendingContent.get(enriched.request_id) || '';
        enriched.completion_tokens = TokenCounter.estimate(content);
        enriched.total_tokens = enriched.prompt_tokens + enriched.completion_tokens;
      }
      if (!enriched.response_body) {
        enriched.response_body = this._pendingResponse.get(enriched.request_id) || null;
      }
    }

    this._pendingContent.delete(enriched.request_id);
    this._pendingResponse.delete(enriched.request_id);

    try {
      this.dao.insert(enriched);
    } catch (err) {
      this.logger.error({ err, requestId: enriched.request_id }, 'metrics_insert_failed');
    }
  }

  buildLogEntry({ requestId, apiKeyId, targetChannel, modelRequested, modelActual,
    promptTokens, completionTokens, totalTokens, latencyMs, statusCode,
    isStream, errorMessage, requestBody, responseBody, responseHeaders, clientIp }) {
    return {
      request_id: requestId,
      api_key_id: apiKeyId || null,
      target_channel: targetChannel,
      model_requested: modelRequested,
      model_actual: modelActual || null,
      prompt_tokens: promptTokens || 0,
      completion_tokens: completionTokens || 0,
      total_tokens: totalTokens || 0,
      latency_ms: latencyMs || 0,
      status_code: statusCode || 0,
      is_stream: isStream || false,
      error_message: errorMessage || null,
      request_body: requestBody || null,
      response_body: responseBody || null,
      response_headers: responseHeaders || null,
      client_ip: clientIp || null,
    };
  }

  _cleanup() {
    const now = Date.now();
    for (const [key, value] of this._pendingContent) {
      if (now - value.timestamp > 600000) {
        this._pendingContent.delete(key);
      }
    }
    for (const [key] of this._pendingResponse) {
      this._pendingResponse.delete(key);
    }
  }

  stop() {
    clearInterval(this._cleanupInterval);
  }
}
