import { buildProviderUrl, detectProvider } from '../../providerPatterns.js';

export function buildOpenAIRequest(internalReq, channel) {
  let url;
  
  if (channel.auto_build_url === 0) {
    url = channel.base_url.replace(/\/+$/, '');
  } else {
    const detected = detectProvider(channel.base_url);
    
    if (detected) {
      url = buildProviderUrl(channel.base_url, 'chat', {
        model: internalReq.model,
        deploymentId: channel.extra_headers ? JSON.parse(channel.extra_headers).deployment_id : undefined,
        apiVersion: channel.extra_headers ? JSON.parse(channel.extra_headers).api_version : undefined,
      });
    } else {
      let baseUrl = channel.base_url.replace(/\/+$/, '');
      
      if (baseUrl.includes('/chat/completions')) {
        baseUrl = baseUrl.replace(/\/v1\/chat\/completions.*$/, '');
        baseUrl = baseUrl.replace(/\/chat\/completions.*$/, '');
      } else if (baseUrl.match(/\/v1$/)) {
        baseUrl = baseUrl.replace(/\/v1$/, '');
      }
      
      url = `${baseUrl}/v1/chat/completions`;
    }
  }

  const body = { ...internalReq };
  if (channel.default_model && !body.model) {
    body.model = channel.default_model;
  }

  const headers = {
    'Content-Type': 'application/json',
  };

  if (channel.api_key) {
    if (channel.auto_build_url !== 0) {
      const detected = detectProvider(channel.base_url);
      if (detected?.provider === 'azure') {
        headers['api-key'] = channel.api_key;
      } else {
        headers['Authorization'] = `Bearer ${channel.api_key}`;
      }
    } else {
      headers['Authorization'] = `Bearer ${channel.api_key}`;
    }
  }

  if (channel.extra_headers) {
    try {
      const extra = typeof channel.extra_headers === 'string'
        ? JSON.parse(channel.extra_headers)
        : channel.extra_headers;
      for (const [key, value] of Object.entries(extra)) {
        if (value && key !== 'deployment_id' && key !== 'api_version') {
          headers[key] = value;
        }
      }
    } catch {}
  }

  return { url, headers, body };
}

export function buildOpenAIModelsRequest(channel) {
  let url;
  
  if (channel.auto_build_url === 0) {
    url = channel.base_url.replace(/\/+$/, '');
  } else {
    const detected = detectProvider(channel.base_url);
    
    if (detected) {
      url = buildProviderUrl(channel.base_url, 'models', {
        deploymentId: channel.extra_headers ? JSON.parse(channel.extra_headers).deployment_id : undefined,
        apiVersion: channel.extra_headers ? JSON.parse(channel.extra_headers).api_version : undefined,
      });
    } else {
      let baseUrl = channel.base_url.replace(/\/+$/, '');
      
      if (baseUrl.includes('/chat/completions')) {
        baseUrl = baseUrl.replace(/\/v1\/chat\/completions.*$/, '');
        baseUrl = baseUrl.replace(/\/chat\/completions.*$/, '');
      } else if (baseUrl.match(/\/v1$/)) {
        baseUrl = baseUrl.replace(/\/v1$/, '');
      }
      
      url = `${baseUrl}/v1/models`;
    }
  }
  
  const headers = {};
  if (channel.api_key) {
    if (channel.auto_build_url !== 0) {
      const detected = detectProvider(channel.base_url);
      if (detected?.provider === 'azure') {
        headers['api-key'] = channel.api_key;
      } else {
        headers['Authorization'] = `Bearer ${channel.api_key}`;
      }
    } else {
      headers['Authorization'] = `Bearer ${channel.api_key}`;
    }
  }
  return { url, headers };
}
