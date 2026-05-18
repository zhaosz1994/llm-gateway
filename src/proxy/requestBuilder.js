import { getAdapter } from '../protocol/adapterRegistry.js';

export function buildProxyRequest(channel, requestBody) {
  const adapter = getAdapter(channel.protocol);
  return adapter.buildRequest(requestBody, channel);
}

export function buildModelsRequest(channel) {
  const adapter = getAdapter(channel.protocol);
  return adapter.buildModelsRequest(channel);
}
