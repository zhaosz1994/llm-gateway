const OPENAI_TO_INTERNAL = {
  'insufficient_quota': 'rate_limit_error',
  'invalid_api_key': 'authentication_error',
  'model_not_found': 'not_found_error',
  'context_length_exceeded': 'invalid_request_error',
  'rate_limit_exceeded': 'rate_limit_error',
  'server_error': 'api_error',
  'invalid_request_error': 'invalid_request_error',
  'authentication_error': 'authentication_error',
};

const ANTHROPIC_TO_INTERNAL = {
  'authentication_error': 'authentication_error',
  'permission_error': 'permission_error',
  'not_found_error': 'not_found_error',
  'request_too_large': 'invalid_request_error',
  'rate_limit_error': 'rate_limit_error',
  'api_error': 'api_error',
  'overloaded_error': 'overloaded_error',
};

export function mapUpstreamError(upstreamError, statusCode, protocol) {
  if (protocol === 'anthropic') {
    return mapAnthropicError(upstreamError, statusCode);
  }
  return mapOpenAIError(upstreamError, statusCode);
}

function mapOpenAIError(upstreamError, statusCode) {
  const err = upstreamError.error || upstreamError;
  const errType = err.type || err.code || '';
  return {
    type: OPENAI_TO_INTERNAL[errType] || inferTypeFromStatus(statusCode),
    message: err.message || 'Unknown error',
  };
}

function mapAnthropicError(upstreamError, statusCode) {
  const errType = upstreamError.error?.type || '';
  return {
    type: ANTHROPIC_TO_INTERNAL[errType] || inferTypeFromStatus(statusCode),
    message: upstreamError.error?.message || 'Unknown error',
  };
}

function inferTypeFromStatus(statusCode) {
  switch (statusCode) {
    case 401: return 'authentication_error';
    case 403: return 'permission_error';
    case 404: return 'not_found_error';
    case 429: return 'rate_limit_error';
    case 500:
    case 502:
    case 503:
    case 504: return 'api_error';
    default: return 'invalid_request_error';
  }
}

export function toAnthropicError(internalError, statusCode) {
  return {
    type: 'error',
    error: {
      type: internalError.type,
      message: internalError.message,
    },
  };
}

export function toOpenAIError(internalError, statusCode) {
  return {
    error: {
      message: internalError.message,
      type: internalError.type,
      param: null,
      code: null,
    },
  };
}

export function formatError(internalError, statusCode, clientProtocol) {
  if (clientProtocol === 'anthropic') {
    return toAnthropicError(internalError, statusCode);
  }
  return toOpenAIError(internalError, statusCode);
}
