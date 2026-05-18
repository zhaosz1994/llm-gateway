export function encodeAnthropicStreamEvent(internalEventStr, context) {
  let event;
  try {
    event = JSON.parse(internalEventStr);
  } catch {
    return '';
  }

  const output = [];

  switch (event.type) {
    case 'content_delta': {
      if (!context._messageStarted) {
        output.push({
          event: 'message_start',
          data: JSON.stringify({
            type: 'message_start',
            message: {
              id: context.messageId || `msg_${Date.now()}`,
              type: 'message',
              role: 'assistant',
              content: [],
              model: event.model || context.model || '',
              stop_reason: null,
              usage: { input_tokens: context.usage?.input_tokens || 0, output_tokens: 0 },
            },
          }),
        });
        output.push({
          event: 'ping',
          data: JSON.stringify({ type: 'ping' }),
        });
        context._messageStarted = true;
      }

      if (context._thinkingBlockStarted) {
        output.push({
          event: 'content_block_stop',
          data: JSON.stringify({
            type: 'content_block_stop',
            index: context._thinkingBlockIndex,
          }),
        });
        context._thinkingBlockStarted = false;
      }

      if (!context._contentBlockStarted) {
        output.push({
          event: 'content_block_start',
          data: JSON.stringify({
            type: 'content_block_start',
            index: context._nextBlockIndex || 0,
            content_block: { type: 'text', text: '' },
          }),
        });
        context._contentBlockStarted = true;
        context._currentBlockIndex = context._nextBlockIndex || 0;
        context._nextBlockIndex = context._currentBlockIndex + 1;
      }

      output.push({
        event: 'content_block_delta',
        data: JSON.stringify({
          type: 'content_block_delta',
          index: context._currentBlockIndex,
          delta: { type: 'text_delta', text: event.text },
        }),
      });
      break;
    }

    case 'reasoning_delta': {
      if (!context._messageStarted) {
        output.push({
          event: 'message_start',
          data: JSON.stringify({
            type: 'message_start',
            message: {
              id: context.messageId || `msg_${Date.now()}`,
              type: 'message',
              role: 'assistant',
              content: [],
              model: event.model || context.model || '',
              stop_reason: null,
              usage: { input_tokens: context.usage?.input_tokens || 0, output_tokens: 0 },
            },
          }),
        });
        output.push({
          event: 'ping',
          data: JSON.stringify({ type: 'ping' }),
        });
        context._messageStarted = true;
      }

      if (context._contentBlockStarted) {
        output.push({
          event: 'content_block_stop',
          data: JSON.stringify({
            type: 'content_block_stop',
            index: context._currentBlockIndex,
          }),
        });
        context._contentBlockStarted = false;
        context._nextBlockIndex = (context._nextBlockIndex || 0) + 1;
      }

      if (!context._thinkingBlockStarted) {
        output.push({
          event: 'content_block_start',
          data: JSON.stringify({
            type: 'content_block_start',
            index: context._nextBlockIndex || 0,
            content_block: { type: 'text', text: '' },
          }),
        });
        context._thinkingBlockStarted = true;
        context._thinkingBlockIndex = context._nextBlockIndex || 0;
        context._currentBlockIndex = context._thinkingBlockIndex;
        context._nextBlockIndex = context._thinkingBlockIndex + 1;
      }

      output.push({
        event: 'content_block_delta',
        data: JSON.stringify({
          type: 'content_block_delta',
          index: context._thinkingBlockIndex,
          delta: { type: 'text_delta', text: event.text },
        }),
      });
      break;
    }

    case 'tool_call_start': {
      if (!context._messageStarted) {
        output.push({
          event: 'message_start',
          data: JSON.stringify({
            type: 'message_start',
            message: {
              id: context.messageId || `msg_${Date.now()}`,
              type: 'message',
              role: 'assistant',
              content: [],
              model: event.model || context.model || '',
              stop_reason: null,
              usage: { input_tokens: context.usage?.input_tokens || 0, output_tokens: 0 },
            },
          }),
        });
        output.push({
          event: 'ping',
          data: JSON.stringify({ type: 'ping' }),
        });
        context._messageStarted = true;
      }

      if (context._thinkingBlockStarted) {
        output.push({
          event: 'content_block_stop',
          data: JSON.stringify({
            type: 'content_block_stop',
            index: context._thinkingBlockIndex,
          }),
        });
        context._thinkingBlockStarted = false;
      }

      if (context._contentBlockStarted) {
        output.push({
          event: 'content_block_stop',
          data: JSON.stringify({
            type: 'content_block_stop',
            index: context._currentBlockIndex,
          }),
        });
        context._contentBlockStarted = false;
      }

      const toolBlockIndex = context._nextBlockIndex || 0;
      context._nextBlockIndex = toolBlockIndex + 1;

      output.push({
        event: 'content_block_start',
        data: JSON.stringify({
          type: 'content_block_start',
          index: toolBlockIndex,
          content_block: {
            type: 'tool_use',
            id: event.tool_call_id,
            name: event.name,
            input: {},
          },
        }),
      });
      context._currentToolBlockIndex = toolBlockIndex;
      break;
    }

    case 'tool_call_delta': {
      output.push({
        event: 'content_block_delta',
        data: JSON.stringify({
          type: 'content_block_delta',
          index: context._currentToolBlockIndex ?? 0,
          delta: {
            type: 'input_json_delta',
            partial_json: event.arguments,
          },
        }),
      });
      break;
    }

    case 'tool_call_end': {
      output.push({
        event: 'content_block_stop',
        data: JSON.stringify({
          type: 'content_block_stop',
          index: context._currentToolBlockIndex ?? 0,
        }),
      });
      break;
    }

    case 'finish':
    case 'done': {
      if (context._contentBlockStarted) {
        output.push({
          event: 'content_block_stop',
          data: JSON.stringify({
            type: 'content_block_stop',
            index: context._currentBlockIndex,
          }),
        });
        context._contentBlockStarted = false;
      }

      if (context._thinkingBlockStarted) {
        output.push({
          event: 'content_block_stop',
          data: JSON.stringify({
            type: 'content_block_stop',
            index: context._thinkingBlockIndex,
          }),
        });
        context._thinkingBlockStarted = false;
      }

      if (!context._messageStarted) {
        output.push({
          event: 'message_start',
          data: JSON.stringify({
            type: 'message_start',
            message: {
              id: context.messageId || `msg_${Date.now()}`,
              type: 'message',
              role: 'assistant',
              content: [],
              model: event.model || context.model || '',
              stop_reason: null,
              usage: { input_tokens: 0, output_tokens: 0 },
            },
          }),
        });
        context._messageStarted = true;
      }

      output.push({
        event: 'message_delta',
        data: JSON.stringify({
          type: 'message_delta',
          delta: { stop_reason: event.finish_reason || 'end_turn' },
          usage: { output_tokens: context.usage?.output_tokens || 0 },
        }),
      });

      output.push({
        event: 'message_stop',
        data: JSON.stringify({ type: 'message_stop' }),
      });
      break;
    }

    case 'usage': {
      context.usage = event.usage;
      break;
    }
  }

  return output.map(e => `event: ${e.event}\ndata: ${e.data}\n\n`).join('');
}
