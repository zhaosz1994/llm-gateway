export function buildAnthropicRequest(internalReq, channel) {
  const messages = [];
  let system = null;

  for (const msg of internalReq.messages) {
    if (msg.role === 'system') {
      system = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
    } else if (msg.role === 'tool') {
      messages.push({
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: msg.tool_call_id,
          content: msg.content,
        }],
      });
    } else if (msg.role === 'assistant' && msg.tool_calls) {
      const content = [];
      if (msg.content) {
        content.push({ type: 'text', text: msg.content });
      }
      for (const tc of msg.tool_calls) {
        content.push({
          type: 'tool_use',
          id: tc.id,
          name: tc.function?.name || tc.name || '',
          input: safeParseJSON(tc.function?.arguments || tc.arguments || '{}'),
        });
      }
      messages.push({ role: 'assistant', content });
    } else {
      messages.push({
        role: msg.role,
        content: denormalizeContent(msg.content),
      });
    }
  }

  const body = {
    model: internalReq.model,
    messages,
    max_tokens: internalReq.max_tokens || 4096,
    stream: internalReq.stream,
  };

  if (system) body.system = system;
  if (internalReq.temperature != null) body.temperature = internalReq.temperature;
  if (internalReq.top_p != null) body.top_p = internalReq.top_p;
  if (internalReq.stop) body.stop_sequences = internalReq.stop;
  if (internalReq.metadata) body.metadata = internalReq.metadata;

  if (internalReq.tools && internalReq.tools.length > 0) {
    body.tools = internalReq.tools.map(tool => ({
      name: tool.function?.name || tool.name || '',
      description: tool.function?.description || tool.description || '',
      input_schema: tool.function?.parameters || tool.parameters || {},
    }));
  }

  if (internalReq.tool_choice) {
    body.tool_choice = convertToAnthropicToolChoice(internalReq.tool_choice);
  }

  if (channel.default_model && !body.model) {
    body.model = channel.default_model;
  }

  let baseUrl = channel.base_url.replace(/\/+$/, '');
  let url;
  
  if (baseUrl.includes('/anthropic/coding')) {
    url = `${baseUrl}/v1/messages`;
  } else {
    url = `${baseUrl}/v1/messages`;
  }

  const headers = {
    'Content-Type': 'application/json',
    'anthropic-version': '2023-06-01',
  };

  if (channel.api_key) {
    headers['x-api-key'] = channel.api_key;
  }

  if (channel.extra_headers) {
    try {
      const extra = typeof channel.extra_headers === 'string'
        ? JSON.parse(channel.extra_headers)
        : channel.extra_headers;
      for (const [key, value] of Object.entries(extra)) {
        if (value) headers[key] = value;
      }
    } catch {}
  }

  return { url, headers, body };
}

function convertToAnthropicToolChoice(tc) {
  if (typeof tc === 'string') {
    switch (tc) {
      case 'auto': return { type: 'auto' };
      case 'required': return { type: 'any' };
      case 'none': return undefined;
      default: return { type: 'auto' };
    }
  }
  if (tc.type === 'function' && tc.function?.name) {
    return { type: 'tool', name: tc.function.name };
  }
  return { type: 'auto' };
}

function denormalizeContent(content) {
  if (typeof content === 'string') return content;
  if (content === null || content === undefined) return '';
  if (Array.isArray(content)) {
    return content.map(item => {
      if (typeof item === 'string') return item;
      if (item.type === 'image_url') {
        return {
          type: 'image',
          source: {
            type: 'url',
            url: item.image_url?.url || '',
          },
        };
      }
      return item;
    });
  }
  return String(content);
}

function safeParseJSON(str) {
  if (typeof str === 'object') return str;
  try {
    return JSON.parse(str);
  } catch {
    return {};
  }
}
