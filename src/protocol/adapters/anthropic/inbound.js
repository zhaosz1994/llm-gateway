export function parseAnthropicRequest(req) {
  const body = req.body;
  const messages = [];

  if (body.system) {
    const systemContent = typeof body.system === 'string'
      ? body.system
      : (Array.isArray(body.system) ? body.system.map(b => b.text || '').join('\n') : String(body.system));
    messages.push({ role: 'system', content: systemContent });
  }

  const anthropicMessages = body.messages || [];
  for (const msg of anthropicMessages) {
    if (msg.role === 'assistant' && Array.isArray(msg.content)) {
      const textParts = msg.content.filter(b => b.type === 'text');
      const toolParts = msg.content.filter(b => b.type === 'tool_use');

      if (toolParts.length > 0) {
        messages.push({
          role: 'assistant',
          content: textParts.length > 0 ? textParts.map(b => b.text).join('') : null,
          tool_calls: toolParts.map((t, i) => ({
            id: t.id,
            type: 'function',
            function: {
              name: t.name,
              arguments: typeof t.input === 'string' ? t.input : JSON.stringify(t.input),
            },
            index: i,
          })),
        });
      } else {
        messages.push({
          role: 'assistant',
          content: normalizeAnthropicContent(msg.content),
        });
      }
    } else if (msg.role === 'user' && Array.isArray(msg.content)) {
      const toolResults = msg.content.filter(b => b.type === 'tool_result');
      const otherContent = msg.content.filter(b => b.type !== 'tool_result');

      if (toolResults.length > 0) {
        for (const tr of toolResults) {
          messages.push({
            role: 'tool',
            tool_call_id: tr.tool_use_id,
            content: typeof tr.content === 'string' ? tr.content : JSON.stringify(tr.content),
          });
        }
      }
      if (otherContent.length > 0) {
        messages.push({
          role: 'user',
          content: normalizeAnthropicContent(otherContent),
        });
      }
    } else {
      messages.push({
        role: msg.role,
        content: normalizeAnthropicContent(msg.content),
      });
    }
  }

  const result = {
    model: body.model,
    messages,
    max_tokens: body.max_tokens,
    stream: body.stream || false,
    temperature: body.temperature,
    top_p: body.top_p,
    stop: body.stop_sequences,
    metadata: body.metadata,
  };

  if (body.tools && body.tools.length > 0) {
    result.tools = body.tools.map(tool => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description || '',
        parameters: tool.input_schema || {},
      },
    }));
  }

  if (body.tool_choice) {
    result.tool_choice = convertAnthropicToolChoice(body.tool_choice);
  }

  return result;
}

function convertAnthropicToolChoice(tc) {
  if (typeof tc === 'string') return tc;
  if (typeof tc === 'object') {
    switch (tc.type) {
      case 'auto': return 'auto';
      case 'any': return 'required';
      case 'tool': return { type: 'function', function: { name: tc.name } };
      case 'none': return 'none';
      default: return 'auto';
    }
  }
  return 'auto';
}

function normalizeAnthropicContent(content) {
  if (typeof content === 'string') return content;
  if (content === null || content === undefined) return '';

  if (Array.isArray(content)) {
    const parts = [];
    for (const block of content) {
      if (typeof block === 'string') {
        parts.push(block);
      } else if (block.type === 'text') {
        parts.push(block.text || '');
      } else if (block.type === 'image' || block.type === 'image_url') {
        parts.push({
          type: 'image_url',
          image_url: {
            url: block.source?.url || block.image_url?.url || block.source?.data
              ? `data:${block.source.media_type || 'image/png'};base64,${block.source.data}`
              : '',
            detail: block.source?.detail || 'auto',
          },
        });
      } else if (block.type === 'tool_use') {
        parts.push({
          type: 'tool_use',
          id: block.id,
          name: block.name,
          input: block.input,
        });
      } else if (block.type === 'tool_result') {
        parts.push({
          type: 'tool_result',
          tool_use_id: block.tool_use_id,
          content: block.content,
        });
      }
    }

    if (parts.every(p => typeof p === 'string')) {
      return parts.join('\n');
    }
    return parts;
  }

  return String(content);
}
