export function parseAnthropicStreamChunk(rawLine, context) {
  const events = [];

  if (!rawLine.startsWith('data: ')) {
    return { events: [rawLine], context };
  }

  let eventType = 'message';
  const prevLine = context._lastEventLine || '';
  if (prevLine.startsWith('event: ')) {
    eventType = prevLine.slice(7).trim();
  }

  try {
    const parsed = JSON.parse(rawLine.slice(6));

    context.messageId = context.messageId || parsed.id || parsed.message?.id;

    switch (eventType) {
      case 'message_start': {
        if (parsed.message) {
          context.model = parsed.message.model || context.model;
          context.usage = parsed.message.usage || {};
        }
        break;
      }

      case 'content_block_start': {
        const block = parsed.content_block;
        if (block?.type === 'tool_use') {
          events.push(JSON.stringify({
            type: 'tool_call_start',
            tool_call_id: block.id,
            name: block.name,
            index: parsed.index ?? 0,
          }));
          context._currentToolIndex = parsed.index ?? 0;
        } else if (block?.type === 'text') {
          context._currentContentBlockIndex = parsed.index ?? 0;
          context._contentBlockStarted = true;
        }
        break;
      }

      case 'content_block_delta': {
        const delta = parsed.delta;
        if (delta?.type === 'text_delta' && delta.text) {
          events.push(JSON.stringify({
            type: 'content_delta',
            text: delta.text,
            model: context.model,
          }));
        } else if (delta?.type === 'input_json_delta' && delta.partial_json) {
          events.push(JSON.stringify({
            type: 'tool_call_delta',
            index: context._currentToolIndex ?? 0,
            arguments: delta.partial_json,
          }));
        } else if (delta?.type === 'thinking_delta' && delta.thinking) {
          events.push(JSON.stringify({
            type: 'reasoning_delta',
            text: delta.thinking,
            model: context.model,
          }));
        }
        break;
      }

      case 'content_block_stop': {
        if (context._currentToolIndex != null && parsed.index === context._currentToolIndex) {
          events.push(JSON.stringify({
            type: 'tool_call_end',
            index: context._currentToolIndex,
          }));
          context._currentToolIndex = null;
        }
        context._contentBlockStarted = false;
        break;
      }

      case 'message_delta': {
        if (parsed.delta?.stop_reason) {
          events.push(JSON.stringify({
            type: 'finish',
            finish_reason: parsed.delta.stop_reason,
            model: context.model,
          }));
        }
        if (parsed.usage) {
          events.push(JSON.stringify({
            type: 'usage',
            usage: parsed.usage,
            model: context.model,
          }));
        }
        break;
      }

      case 'message_stop': {
        events.push(JSON.stringify({ type: 'done' }));
        break;
      }

      case 'ping':
        break;

      default:
        break;
    }

  } catch {
    events.push(rawLine);
  }

  return { events, context };
}
