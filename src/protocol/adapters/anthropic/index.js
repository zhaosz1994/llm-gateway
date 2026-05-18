import { buildAnthropicRequest } from './outbound.js';
import { parseAnthropicStreamChunk } from './streamParser.js';
import { encodeAnthropicStreamEvent } from './streamEncoder.js';

export const anthropicAdapter = {
  protocol: 'anthropic',

  buildRequest(internalReq, channel) {
    return buildAnthropicRequest(internalReq, channel);
  },

  buildModelsRequest(channel) {
    const url = `${channel.base_url.replace(/\/+$/, '')}/v1/models`;
    const headers = {};
    if (channel.api_key) {
      headers['x-api-key'] = channel.api_key;
    }
    return { url, headers };
  },

  parseResponse(upstreamResponse, requestModel) {
    if (!upstreamResponse || typeof upstreamResponse !== 'object') return upstreamResponse;

    const result = {
      id: upstreamResponse.id,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: requestModel || upstreamResponse.model,
      choices: [{
        index: 0,
        message: convertAnthropicMessage(upstreamResponse),
        finish_reason: upstreamResponse.stop_reason || 'stop',
      }],
      usage: {
        prompt_tokens: upstreamResponse.usage?.input_tokens || 0,
        completion_tokens: upstreamResponse.usage?.output_tokens || 0,
        total_tokens: (upstreamResponse.usage?.input_tokens || 0) + (upstreamResponse.usage?.output_tokens || 0),
      },
    };

    return result;
  },

  streamParser: {
    parse: parseAnthropicStreamChunk,
  },

  streamEncoder: {
    encode: encodeAnthropicStreamEvent,
  },
};

function convertAnthropicMessage(response) {
  const message = { role: 'assistant', content: '' };
  const toolCalls = [];

  if (Array.isArray(response.content)) {
    const textParts = [];
    for (const block of response.content) {
      if (block.type === 'text') {
        textParts.push(block.text);
      } else if (block.type === 'tool_use') {
        toolCalls.push({
          id: block.id,
          type: 'function',
          function: {
            name: block.name,
            arguments: typeof block.input === 'string' ? block.input : JSON.stringify(block.input),
          },
        });
      }
    }
    message.content = textParts.join('');
  }

  if (toolCalls.length > 0) {
    message.tool_calls = toolCalls;
  }

  return message;
}
