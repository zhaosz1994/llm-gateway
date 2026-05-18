import { buildOpenAIRequest, buildOpenAIModelsRequest } from './outbound.js';
import { parseOpenAIStreamChunk } from './streamParser.js';
import { encodeOpenAIStreamEvent } from './streamEncoder.js';

export const openaiAdapter = {
  protocol: 'openai',

  buildRequest(internalReq, channel) {
    return buildOpenAIRequest(internalReq, channel);
  },

  buildModelsRequest(channel) {
    return buildOpenAIModelsRequest(channel);
  },

  parseResponse(upstreamResponse, requestModel) {
    if (requestModel && upstreamResponse && typeof upstreamResponse === 'object') {
      upstreamResponse.model = requestModel;
    }
    return upstreamResponse;
  },

  streamParser: {
    parse: parseOpenAIStreamChunk,
  },

  streamEncoder: {
    encode: encodeOpenAIStreamEvent,
  },
};
