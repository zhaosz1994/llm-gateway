import { buildModelsRequest } from '../../proxy/requestBuilder.js';

export function createModelsHandler(deps) {
  const { channelPool, logger } = deps;

  return async (req, res) => {
    try {
      const channels = channelPool.getAll();
      const allModels = [];

      const results = await Promise.allSettled(
        channels.map(async (channel) => {
          const protocol = channel.protocol || 'openai';

          if (protocol === 'anthropic') {
            return [{
              id: channel.default_model || 'claude-3-sonnet',
              object: 'model',
              created: Math.floor(Date.now() / 1000),
              owned_by: channel.name,
            }];
          }

          try {
            const { url, headers } = buildModelsRequest(channel);
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);

            const response = await fetch(url, { headers, signal: controller.signal });
            clearTimeout(timeout);

            if (response.ok) {
              const data = await response.json();
              if (data.data && Array.isArray(data.data)) {
                return data.data;
              }
            }
            return null;
          } catch {
            return null;
          }
        })
      );

      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        if (result.status === 'fulfilled' && result.value) {
          allModels.push(...result.value);
        } else {
          const channel = channels[i];
          if (channel.default_model) {
            allModels.push({
              id: channel.default_model,
              object: 'model',
              created: Math.floor(Date.now() / 1000),
              owned_by: channel.name,
            });
          }
        }
      }

      const uniqueModels = [];
      const seen = new Set();
      for (const m of allModels) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          uniqueModels.push(m);
        }
      }

      return res.json({
        object: 'list',
        data: uniqueModels,
      });
    } catch (err) {
      logger.error({ err }, 'models_list_failed');
      return res.status(500).json({
        error: {
          message: 'Failed to list models',
          type: 'server_error',
          param: null,
          code: null,
        }
      });
    }
  };
}
