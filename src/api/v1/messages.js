import { parseAnthropicRequest } from '../../protocol/adapters/anthropic/inbound.js';
import { formatError, mapUpstreamError } from '../../protocol/errorMapper.js';
import { shouldSimulateTools, simulateToolsInPrompt, stripToolsFromRequest } from '../../protocol/toolSimulator.js';
import { buildProxyRequest } from '../../proxy/requestBuilder.js';
import { StreamHandler, CircuitBreaker } from '../../proxy/streamHandler.js';
import { TokenCounter } from '../../metrics/tokenCounter.js';
import { getAdapter } from '../../protocol/adapterRegistry.js';

const circuitBreaker = new CircuitBreaker();

export function createAnthropicChatHandler(deps) {
  const { routerEngine, channelPool, collector, logger, config } = deps;
  const handler = new StreamHandler(config);

  return async (req, res) => {
    const clientProtocol = 'anthropic';

    let internalReq;
    try {
      internalReq = parseAnthropicRequest(req);
    } catch (err) {
      return res.status(400).json(formatError(
        { type: 'invalid_request_error', message: `Invalid Anthropic request: ${err.message}` },
        400,
        clientProtocol,
      ));
    }

    const { model, messages } = internalReq;

    if (!model || !messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json(formatError(
        { type: 'invalid_request_error', message: 'Missing required fields: model and messages[]' },
        400,
        clientProtocol,
      ));
    }

    if (req.apiKey && req.apiKey.allowed_models) {
      const allowed = req.apiKey.allowed_models;
      if (!allowed.includes('*') && !allowed.includes(model)) {
        return res.status(403).json(formatError(
          { type: 'insufficient_quota', message: `Model '${model}' is not allowed for this API key` },
          403,
          clientProtocol,
        ));
      }
    }

    const routeResult = await routerEngine.resolve(model, messages);
    const channel = channelPool.getByName(routeResult.channel);

    if (!channel) {
      return res.status(502).json(formatError(
        { type: 'api_error', message: `Channel '${routeResult.channel}' not found or inactive` },
        502,
        clientProtocol,
      ));
    }

    const breakerState = circuitBreaker.getState(channel.name);
    if (breakerState === 'open') {
      return res.status(503).json(formatError(
        { type: 'api_error', message: `Channel '${channel.name}' is temporarily unavailable` },
        503,
        clientProtocol,
      ));
    }

    const targetModel = routeResult.modelOverride || routeResult.remappedModel || model;
    let proxyBody = { ...internalReq, model: targetModel };

    if (shouldSimulateTools(channel, proxyBody)) {
      const systemSuffix = simulateToolsInPrompt(proxyBody.tools);
      proxyBody = stripToolsFromRequest(proxyBody, systemSuffix);
    }

    const upstreamProtocol = channel.protocol || 'openai';
    const reasoningStrategy = channel.reasoning_strategy || 'wrap';
    const { url, headers, body } = buildProxyRequest(channel, proxyBody);
    const shouldReturnRequestModel = channel.return_request_model === 1;

    const requestBodyStr = JSON.stringify({
      model: targetModel,
      messages: internalReq.messages,
      stream: internalReq.stream,
      temperature: internalReq.temperature,
      max_tokens: internalReq.max_tokens,
    });

    const promptTokens = TokenCounter.estimate(
      messages.map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join(''),
    );

    const startTime = Date.now();

    const result = await handler._doProxy(url, headers, body, channel, req.requestId, logger);
    const latencyMs = Date.now() - startTime;

    if (result.type === 'stream') {
      await handler.pipeStream(
        result.response, res, req.requestId, collector,
        shouldReturnRequestModel ? model : null,
        clientProtocol, upstreamProtocol, reasoningStrategy,
      );

      setImmediate(() => {
        collector.record(collector.buildLogEntry({
          requestId: req.requestId,
          apiKeyId: req.apiKey?.id,
          targetChannel: channel.name,
          modelRequested: model,
          modelActual: targetModel,
          promptTokens,
          completionTokens: 0,
          totalTokens: promptTokens,
          latencyMs,
          statusCode: 200,
          isStream: true,
          requestBody: requestBodyStr,
          clientIp: req.ip,
        }));
        circuitBreaker.recordSuccess(channel.name);
      });
      return;
    }

    if (result.type === 'error') {
      circuitBreaker.recordFailure(channel.name);

      const statusCode = result.error?.status || 502;
      const internalError = result.error?.data
        ? mapUpstreamError(result.error.data, statusCode, upstreamProtocol)
        : { type: 'api_error', message: result.error?.message || 'Upstream request failed' };

      collector.record(collector.buildLogEntry({
        requestId: req.requestId,
        apiKeyId: req.apiKey?.id,
        targetChannel: channel.name,
        modelRequested: model,
        modelActual: targetModel,
        promptTokens,
        completionTokens: 0,
        totalTokens: promptTokens,
        latencyMs,
        statusCode,
        isStream: false,
        errorMessage: internalError.message,
        requestBody: requestBodyStr,
        responseBody: JSON.stringify(result.error?.data || result.error || {}),
        responseHeaders: result.error?.responseHeaders || result.responseHeaders,
        clientIp: req.ip,
      }));

      return res.status(statusCode).json(formatError(internalError, statusCode, clientProtocol));
    }

    const upstreamAdapter = getAdapter(upstreamProtocol);
    let normalizedData = result.data;

    if (upstreamProtocol === 'anthropic') {
      normalizedData = upstreamAdapter.parseResponse(result.data, shouldReturnRequestModel ? model : null);
    } else {
      if (shouldReturnRequestModel && normalizedData && typeof normalizedData === 'object') {
        normalizedData.model = model;
      }
    }

    if (result.status >= 200 && result.status < 300) {
      circuitBreaker.recordSuccess(channel.name);
    } else {
      circuitBreaker.recordFailure(channel.name);
    }

    const usage = normalizedData?.usage;
    const completionTokens = usage?.completion_tokens || 0;
    const totalTokens = usage?.total_tokens || promptTokens + completionTokens;

    collector.record(collector.buildLogEntry({
      requestId: req.requestId,
      apiKeyId: req.apiKey?.id,
      targetChannel: channel.name,
      modelRequested: model,
      modelActual: targetModel,
      promptTokens: usage?.prompt_tokens || promptTokens,
      completionTokens,
      totalTokens,
      latencyMs,
      statusCode: result.status,
      isStream: false,
      errorMessage: result.status >= 300 ? normalizedData?.error?.message : null,
      requestBody: requestBodyStr,
      responseBody: JSON.stringify(normalizedData || {}),
      responseHeaders: result.responseHeaders,
      clientIp: req.ip,
    }));

    if (result.status >= 400) {
      const internalError = mapUpstreamError(normalizedData, result.status, upstreamProtocol);
      return res.status(result.status).json(formatError(internalError, result.status, clientProtocol));
    }

    if (upstreamProtocol === 'anthropic') {
      return res.status(result.status).json(normalizedData);
    }

    return res.status(result.status).json(normalizedData);
  };
}
