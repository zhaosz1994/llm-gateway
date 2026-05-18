import { getAdapter } from './adapterRegistry.js';

export class StreamPipeline {
  constructor(upstreamProtocol, clientProtocol, reasoningStrategy, requestModel) {
    this.upstreamAdapter = getAdapter(upstreamProtocol);
    this.clientAdapter = getAdapter(clientProtocol);
    this.clientProtocol = clientProtocol;
    this.reasoningStrategy = reasoningStrategy || 'wrap';
    this.requestModel = requestModel || null;
    this.parseContext = {};
    this.encodeContext = {};
    this.buffer = '';
  }

  processChunk(rawChunk) {
    this.buffer += rawChunk;
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop() || '';

    const outputParts = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        continue;
      }

      if (trimmed.startsWith('event: ')) {
        this.parseContext._lastEventLine = trimmed;
        continue;
      }

      const { events } = this.upstreamAdapter.streamParser.parse(trimmed, this.parseContext);

      for (const internalEvent of events) {
        let processedEvent = this._applyModelOverride(internalEvent);
        processedEvent = this._applyReasoningStrategy(processedEvent);
        if (processedEvent === null) continue;

        const encoded = this.clientAdapter.streamEncoder.encode(processedEvent, this.encodeContext);
        if (encoded) {
          outputParts.push(encoded);
        }

        this._collectMetrics(processedEvent);
      }
    }

    return outputParts.join('');
  }

  flush() {
    if (this.buffer.trim()) {
      const remaining = this.buffer.trim();
      this.buffer = '';

      const { events } = this.upstreamAdapter.streamParser.parse(remaining, this.parseContext);
      const outputParts = [];

      for (let internalEvent of events) {
        internalEvent = this._applyModelOverride(internalEvent);
        internalEvent = this._applyReasoningStrategy(internalEvent);
        if (internalEvent === null) continue;

        const encoded = this.clientAdapter.streamEncoder.encode(internalEvent, this.encodeContext);
        if (encoded) outputParts.push(encoded);
      }

      return outputParts.join('');
    }
    return '';
  }

  _applyModelOverride(internalEventStr) {
    if (!this.requestModel) return internalEventStr;

    let event;
    try {
      event = JSON.parse(internalEventStr);
    } catch {
      return internalEventStr;
    }

    if (event.model !== undefined) {
      event.model = this.requestModel;
    }

    return JSON.stringify(event);
  }

  _applyReasoningStrategy(internalEventStr) {
    let event;
    try {
      event = JSON.parse(internalEventStr);
    } catch {
      return internalEventStr;
    }

    if (event.type !== 'reasoning_delta') {
      return internalEventStr;
    }

    switch (this.reasoningStrategy) {
      case 'strip':
        return null;

      case 'tag':
        return JSON.stringify({
          type: 'content_delta',
          text: `<think reasoning="true">${event.text}</think >`,
          model: event.model,
        });

      case 'wrap':
      default:
        return JSON.stringify({
          type: 'content_delta',
          text: event.text,
          model: event.model,
        });
    }
  }

  _collectMetrics(internalEventStr) {
    try {
      const event = JSON.parse(internalEventStr);
      if (event.type === 'content_delta' && event.text) {
        if (this._onContentDelta) {
          this._onContentDelta(event.text);
        }
      }
    } catch {}
  }

  onContentDelta(callback) {
    this._onContentDelta = callback;
  }
}
