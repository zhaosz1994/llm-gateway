import { buildProviderUrl, detectProvider } from '../../protocol/providerPatterns.js';

export function createChannelsRouter(deps) {
  const { channelDao, channelPool, logger } = deps;

  const buildModelsUrl = (baseUrl, extraHeaders = '{}') => {
    if (!baseUrl) return baseUrl;
    
    const detected = detectProvider(baseUrl);
    
    if (detected) {
      let deploymentId, apiVersion;
      try {
        const extra = typeof extraHeaders === 'string' ? JSON.parse(extraHeaders) : extraHeaders;
        deploymentId = extra.deployment_id;
        apiVersion = extra.api_version;
      } catch {}
      
      return buildProviderUrl(baseUrl, 'models', { deploymentId, apiVersion });
    }
    
    let url = baseUrl.trim().replace(/\/$/, '');
    
    if (url.includes('/models')) {
      return url;
    }
    
    if (url.includes('/chat/completions')) {
      return url.replace(/\/chat\/completions.*$/, '/models');
    }
    
    if (url.match(/\/v1(\/|$)/)) {
      return url.replace(/\/v1.*$/, '/v1/models');
    }
    
    return url + '/v1/models';
  };

  return async (req, res) => {
    const method = req.method;
    const id = req.params.id;
    const url = req.originalUrl || req.url;

    try {
      if (method === 'POST' && url.endsWith('/test')) {
        const body = req.body;
        const baseUrl = body.base_url;
        const apiKey = body.api_key;
        const channelId = body.channel_id;

        let useApiKey = apiKey;
        let extraHeaders = '{}';
        if (!useApiKey && channelId) {
          const channel = channelDao.getById(channelId);
          if (channel && channel.api_key) {
            useApiKey = channel.api_key;
          }
          if (channel && channel.extra_headers) {
            extraHeaders = channel.extra_headers;
          }
        }

        if (!baseUrl) {
          return res.status(400).json({ error: { message: 'base_url is required' } });
        }

        try {
          const testUrl = buildModelsUrl(baseUrl, extraHeaders);
          const headers = { 'Content-Type': 'application/json' };
          if (useApiKey) {
            const protocol = body.protocol || 'openai';
            if (protocol === 'anthropic') {
              headers['x-api-key'] = useApiKey;
            } else {
              const detected = detectProvider(baseUrl);
              if (detected?.provider === 'azure') {
                headers['api-key'] = useApiKey;
              } else {
                headers['Authorization'] = `Bearer ${useApiKey}`;
              }
            }
          }

          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 10000);

          const response = await fetch(testUrl, {
            method: 'GET',
            headers,
            signal: controller.signal
          });
          clearTimeout(timeout);

          if (response.ok) {
            const data = await response.json();
            const modelCount = data.data?.length || 0;
            return res.json({ success: true, model_count: modelCount });
          } else {
            const errorText = await response.text().catch(() => '');
            return res.json({ success: false, error: `HTTP ${response.status}: ${errorText.slice(0, 100)}` });
          }
        } catch (err) {
          return res.json({ success: false, error: err.message || 'Connection failed' });
        }
      }

      if (method === 'POST' && url.endsWith('/models')) {
        const body = req.body;
        const baseUrl = body.base_url;
        const apiKey = body.api_key;
        const channelId = body.channel_id;

        let useApiKey = apiKey;
        let extraHeaders = '{}';
        if (!useApiKey && channelId) {
          const channel = channelDao.getById(channelId);
          if (channel && channel.api_key) {
            useApiKey = channel.api_key;
          }
          if (channel && channel.extra_headers) {
            extraHeaders = channel.extra_headers;
          }
        }

        if (!baseUrl) {
          return res.status(400).json({ error: { message: 'base_url is required' } });
        }

        try {
          const modelsUrl = buildModelsUrl(baseUrl, extraHeaders);
          const headers = { 'Content-Type': 'application/json' };
          if (useApiKey) {
            const protocol = body.protocol || 'openai';
            if (protocol === 'anthropic') {
              headers['x-api-key'] = useApiKey;
            } else {
              const detected = detectProvider(baseUrl);
              if (detected?.provider === 'azure') {
                headers['api-key'] = useApiKey;
              } else {
                headers['Authorization'] = `Bearer ${useApiKey}`;
              }
            }
          }

          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 15000);

          const response = await fetch(modelsUrl, {
            method: 'GET',
            headers,
            signal: controller.signal
          });
          clearTimeout(timeout);

          if (response.ok) {
            const data = await response.json();
            const models = (data.data || []).map(m => ({
              id: m.id,
              owned_by: m.owned_by || m.owner || 'unknown'
            }));
            return res.json({ models });
          } else {
            const errorText = await response.text().catch(() => '');
            return res.status(response.status).json({ error: { message: `HTTP ${response.status}: ${errorText.slice(0, 100)}` } });
          }
        } catch (err) {
          return res.status(500).json({ error: { message: err.message || 'Failed to fetch models' } });
        }
      }

      if (method === 'GET' && url.endsWith('/health')) {
        const channels = channelDao.getAll().filter(ch => ch.is_active);
        const health = {};
        
        await Promise.all(channels.map(async (ch) => {
          try {
            const testUrl = buildModelsUrl(ch.base_url, ch.extra_headers);
            const headers = { 'Content-Type': 'application/json' };
            if (ch.api_key) {
              const protocol = ch.protocol || 'openai';
              if (protocol === 'anthropic') {
                headers['x-api-key'] = ch.api_key;
              } else {
                const detected = detectProvider(ch.base_url);
                if (detected?.provider === 'azure') {
                  headers['api-key'] = ch.api_key;
                } else {
                  headers['Authorization'] = `Bearer ${ch.api_key}`;
                }
              }
            }
            
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);
            
            const response = await fetch(testUrl, {
              method: 'GET',
              headers,
              signal: controller.signal
            });
            clearTimeout(timeout);
            
            health[ch.name] = response.ok;
          } catch {
            health[ch.name] = false;
          }
        }));
        
        return res.json({ data: health });
      }

      if (method === 'GET' && !id) {
        const includeKey = req.query.include_key === 'true';
        const channels = channelDao.getAll().map(ch => {
          const { api_key, ...safe } = ch;
          safe.api_key_set = !!api_key && api_key.length > 0;
          if (includeKey) {
            safe.api_key = api_key || '';
          }
          return safe;
        });
        return res.json({ data: channels });
      }

      if (method === 'GET' && id) {
        const channel = channelDao.getById(id);
        if (!channel) return res.status(404).json({ error: { message: 'Channel not found' } });
        const { api_key, ...safe } = channel;
        safe.api_key_set = !!api_key && api_key.length > 0;
        return res.json({ data: safe });
      }

      if (method === 'POST') {
        const body = req.body;
        if (!body.name || !body.base_url) {
          return res.status(400).json({ error: { message: 'name and base_url are required' } });
        }
        if (body.timeout_ms !== undefined && body.timeout_ms < 1000) {
          return res.status(400).json({ error: { message: 'timeout_ms must be >= 1000' } });
        }
        body.base_url = body.base_url.trim().replace(/\/$/, '');
        const channel = channelDao.create(body);
        channelPool.invalidateCache();
        return res.status(201).json({ data: channel });
      }

      if (method === 'PUT' && id) {
        const body = req.body;
        if (body.timeout_ms !== undefined && body.timeout_ms < 1000) {
          return res.status(400).json({ error: { message: 'timeout_ms must be >= 1000' } });
        }
        if (body.base_url) {
          body.base_url = body.base_url.trim().replace(/\/$/, '');
        }
        const channel = channelDao.update(id, body);
        if (!channel) return res.status(404).json({ error: { message: 'Channel not found' } });
        channelPool.invalidateCache();
        return res.json({ data: channel });
      }

      if (method === 'DELETE' && id) {
        const deleted = channelDao.delete(id);
        if (!deleted) return res.status(404).json({ error: { message: 'Channel not found' } });
        channelPool.invalidateCache();
        return res.json({ data: { deleted: true } });
      }

      if (method === 'PATCH' && id && (req.originalUrl || req.url).endsWith('/toggle')) {
        const channel = channelDao.toggle(id);
        if (!channel) return res.status(404).json({ error: { message: 'Channel not found' } });
        channelPool.invalidateCache();
        return res.json({ data: channel });
      }

      return res.status(405).json({ error: { message: 'Method not allowed' } });
    } catch (err) {
      if (err.message?.includes('UNIQUE constraint')) {
        return res.status(409).json({ error: { message: 'Channel name already exists' } });
      }
      logger.error({ err }, 'channels_operation_failed');
      return res.status(500).json({ error: { message: 'Internal error' } });
    }
  };
}
