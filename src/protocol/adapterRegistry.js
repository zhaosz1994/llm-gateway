const adapters = new Map();

export function registerAdapter(adapter) {
  adapters.set(adapter.protocol, adapter);
}

export function getAdapter(protocol) {
  return adapters.get(protocol || 'openai') || adapters.get('openai');
}

export function listProtocols() {
  return Array.from(adapters.keys());
}
