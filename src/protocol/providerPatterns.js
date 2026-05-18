const PROVIDER_PATTERNS = {
  zhipu: {
    patterns: ['open.bigmodel.cn', 'bigmodel.cn'],
    chatPath: '/api/paas/v4/chat/completions',
    modelsPath: '/api/paas/v4/models',
  },
  volcengine: {
    patterns: ['ark.cn-beijing.volces.com', 'ark.ap-southeast.volces.com'],
    chatPath: '/api/v3/chat/completions',
    modelsPath: '/api/v3/models',
    keepPath: false,
    preserveApiPath: true,
  },
  aliyun: {
    patterns: ['dashscope.aliyuncs.com'],
    chatPath: '/compatible-mode/v1/chat/completions',
    modelsPath: '/compatible-mode/v1/models',
    keepPath: true,
  },
  tencent: {
    patterns: ['hunyuan.cloud.tencent.com'],
    chatPath: '/v1/chat/completions',
    modelsPath: '/v1/models',
  },
  baidu_coding: {
    patterns: ['/v2/coding'],
    chatPath: '/chat/completions',
    modelsPath: '/models',
    useBasePath: true,
  },
  baidu_anthropic: {
    patterns: ['/anthropic/coding'],
    chatPath: '/v1/messages',
    modelsPath: '/v1/models',
    useBasePath: true,
  },
  azure: {
    patterns: ['.openai.azure.com'],
    chatPath: '/openai/deployments/{deployment-id}/chat/completions',
    modelsPath: '/openai/deployments',
    requiresDeployment: true,
  },
  gemini: {
    patterns: ['generativelanguage.googleapis.com'],
    chatPath: '/v1beta/models/{model}:generateContent',
    modelsPath: '/v1beta/models',
    differentApi: true,
  },
};

export function detectProvider(baseUrl) {
  if (!baseUrl) return null;
  
  const url = baseUrl.toLowerCase();
  
  for (const [provider, config] of Object.entries(PROVIDER_PATTERNS)) {
    for (const pattern of config.patterns) {
      if (url.includes(pattern.toLowerCase())) {
        return { provider, config };
      }
    }
  }
  
  return null;
}

export function buildProviderUrl(baseUrl, type = 'chat', options = {}) {
  const detected = detectProvider(baseUrl);
  
  if (!detected) {
    return buildStandardUrl(baseUrl, type);
  }
  
  const { config } = detected;
  let url = baseUrl.replace(/\/+$/, '');
  
  if (config.useBasePath) {
    const path = type === 'chat' ? config.chatPath : config.modelsPath;
    return url + path;
  }
  
  if (config.keepPath) {
    return url + (type === 'chat' ? config.chatPath : config.modelsPath);
  }
  
  if (config.preserveApiPath) {
    const apiMatch = url.match(/(\/api\/(?:coding\/)?v\d+)/);
    if (apiMatch) {
      const basePath = url.substring(0, url.indexOf(apiMatch[1]) + apiMatch[1].length);
      return basePath + (type === 'chat' ? '/chat/completions' : '/models');
    }
  }
  
  if (config.requiresDeployment) {
    const deploymentId = options.deploymentId || 'default';
    const apiVersion = options.apiVersion || '2024-02-01';
    if (type === 'chat') {
      return `${url}/openai/deployments/${deploymentId}/chat/completions?api-version=${apiVersion}`;
    } else {
      return `${url}/openai/deployments?api-version=${apiVersion}`;
    }
  }
  
  if (config.differentApi) {
    const model = options.model || 'default';
    if (type === 'chat') {
      return `${url}/v1beta/models/${model}:generateContent`;
    } else {
      return `${url}/v1beta/models`;
    }
  }
  
  url = cleanBaseUrl(url);
  const path = type === 'chat' ? config.chatPath : config.modelsPath;
  return url + path;
}

function buildStandardUrl(baseUrl, type) {
  let url = baseUrl.replace(/\/+$/, '');
  
  if (url.includes('/chat/completions')) {
    url = url.replace(/\/v1\/chat\/completions.*$/, '');
    url = url.replace(/\/chat\/completions.*$/, '');
  } else if (url.match(/\/v1$/)) {
    url = url.replace(/\/v1$/, '');
  }
  
  if (type === 'chat') {
    return `${url}/v1/chat/completions`;
  } else {
    return `${url}/v1/models`;
  }
}

function cleanBaseUrl(url) {
  url = url.replace(/\/chat\/completions.*$/, '');
  url = url.replace(/\/models.*$/, '');
  url = url.replace(/\/v1$/, '');
  return url;
}

export function getProviderConfig(baseUrl) {
  const detected = detectProvider(baseUrl);
  if (!detected) return null;
  return detected.config;
}
