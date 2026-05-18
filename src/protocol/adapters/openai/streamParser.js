export function parseOpenAIStreamChunk(rawLine, context) {
  const events = [];

  if (!rawLine.startsWith('data: ')) {
    return { events: [rawLine], context };
  }

  if (rawLine === 'data: [DONE]') {
    events.push(JSON.stringify({ type: 'done' }));
    return { events, context };
  }

  try {
    const parsed = JSON.parse(rawLine.slice(6));
    const choice = parsed.choices?.[0];
    if (!choice) return { events: [rawLine], context };

    const delta = choice.delta;

    if (delta?.reasoning) {
      events.push(JSON.stringify({
        type: 'reasoning_delta',
        text: delta.reasoning,
        model: parsed.model,
      }));
    }

    if (delta?.content) {
      events.push(JSON.stringify({
        type: 'content_delta',
        text: delta.content,
        model: parsed.model,
      }));
    }

    if (delta?.tool_calls) {
      for (const tc of delta.tool_calls) {
        if (tc.id) {
          events.push(JSON.stringify({
            type: 'tool_call_start',
            tool_call_id: tc.id,
            name: tc.function?.name || '',
            index: tc.index ?? 0,
          }));
        }
        if (tc.function?.arguments) {
          events.push(JSON.stringify({
            type: 'tool_call_delta',
            index: tc.index ?? 0,
            arguments: tc.function.arguments,
          }));
        }
      }
    }

    if (parsed.usage) {
      events.push(JSON.stringify({
        type: 'usage',
        usage: parsed.usage,
        model: parsed.model,
      }));
    }

    if (choice.finish_reason) {
      events.push(JSON.stringify({
        type: 'finish',
        finish_reason: choice.finish_reason,
        model: parsed.model,
      }));
    }

    context.model = parsed.model || context.model;
    context.messageId = context.messageId || parsed.id;

  } catch {
    events.push(rawLine);
  }

  return { events, context };
}
