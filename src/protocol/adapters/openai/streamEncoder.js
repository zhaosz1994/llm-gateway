export function encodeOpenAIStreamEvent(internalEventStr, context) {
  let event;
  try {
    event = JSON.parse(internalEventStr);
  } catch {
    return '';
  }

  const output = [];
  const id = context.messageId || 'chatcmpl-gateway';
  const model = event.model || context.model || '';

  switch (event.type) {
    case 'content_delta': {
      output.push(`data: ${JSON.stringify({
        id,
        object: 'chat.completion.chunk',
        choices: [{
          index: 0,
          delta: { content: event.text },
          finish_reason: null,
        }],
        model,
      })}\n\n`);
      break;
    }

    case 'reasoning_delta': {
      output.push(`data: ${JSON.stringify({
        id,
        object: 'chat.completion.chunk',
        choices: [{
          index: 0,
          delta: { content: event.text },
          finish_reason: null,
        }],
        model,
      })}\n\n`);
      break;
    }

    case 'tool_call_start': {
      output.push(`data: ${JSON.stringify({
        id,
        object: 'chat.completion.chunk',
        choices: [{
          index: 0,
          delta: {
            tool_calls: [{
              index: event.index,
              id: event.tool_call_id,
              type: 'function',
              function: { name: event.name, arguments: '' },
            }],
          },
          finish_reason: null,
        }],
        model,
      })}\n\n`);
      break;
    }

    case 'tool_call_delta': {
      output.push(`data: ${JSON.stringify({
        id,
        object: 'chat.completion.chunk',
        choices: [{
          index: 0,
          delta: {
            tool_calls: [{
              index: event.index,
              function: { arguments: event.arguments },
            }],
          },
          finish_reason: null,
        }],
        model,
      })}\n\n`);
      break;
    }

    case 'finish':
    case 'done': {
      output.push(`data: ${JSON.stringify({
        id,
        object: 'chat.completion.chunk',
        choices: [{
          index: 0,
          delta: {},
          finish_reason: event.finish_reason || 'stop',
        }],
        model,
        usage: event.usage || undefined,
      })}\n\n`);
      output.push('data: [DONE]\n\n');
      break;
    }

    case 'usage': {
      context.usage = event.usage;
      break;
    }
  }

  return output.join('');
}
