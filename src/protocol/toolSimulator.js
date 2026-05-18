export function simulateToolsInPrompt(tools) {
  if (!tools || tools.length === 0) return '';

  const toolDescriptions = tools.map(t => {
    const fn = t.function || t;
    const params = fn.parameters ? JSON.stringify(fn.parameters) : '{}';
    return `- ${fn.name}(${params}): ${fn.description || ''}`;
  }).join('\n');

  return '\n\nYou have access to the following tools:\n' + toolDescriptions +
    '\n\nWhen you need to call a tool, respond with a JSON block in this exact format:\n' +
    '```json\n{"tool_calls": [{"name": "function_name", "arguments": {"param": "value"}}]}\n```\n' +
    'Do not include any other text when calling a tool. Wait for the tool result before continuing.';
}

export function extractSimulatedToolCall(content) {
  if (!content || typeof content !== 'string') return null;

  const match = content.match(/```json\s*(\{[\s\S]*?"tool_calls"[\s\S]*?\})\s*```/);
  if (!match) return null;

  try {
    const parsed = JSON.parse(match[1]);
    if (parsed.tool_calls && Array.isArray(parsed.tool_calls)) {
      return parsed.tool_calls.map(tc => ({
        id: `sim_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        type: 'function',
        function: {
          name: tc.name,
          arguments: typeof tc.arguments === 'string' ? tc.arguments : JSON.stringify(tc.arguments),
        },
      }));
    }
  } catch {}

  return null;
}

export function shouldSimulateTools(channel, requestBody) {
  if (!requestBody.tools || requestBody.tools.length === 0) return false;
  return channel.supports_tool_calling === 0;
}

export function stripToolsFromRequest(requestBody, systemSuffix) {
  const body = { ...requestBody };
  delete body.tools;
  delete body.tool_choice;

  if (systemSuffix) {
    const systemIdx = body.messages.findIndex(m => m.role === 'system');
    if (systemIdx >= 0) {
      body.messages[systemIdx] = {
        ...body.messages[systemIdx],
        content: body.messages[systemIdx].content + systemSuffix,
      };
    } else {
      body.messages.unshift({ role: 'system', content: systemSuffix.trim() });
    }
  }

  return body;
}
