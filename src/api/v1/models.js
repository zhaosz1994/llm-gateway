export function createModelsHandler(deps) {
  const { channelPool, logger, config, routerEngine } = deps;

  return async (req, res) => {
    try {
      const channels = channelPool.getAll();
      const modelMap = new Map();
      const mappingValues = new Set();

      const globalMapping = config.routing?.model_mapping || {};
      for (const [key, value] of Object.entries(globalMapping)) {
        mappingValues.add(value);
        if (!modelMap.has(key)) {
          modelMap.set(key, {
            id: key,
            object: 'model',
            created: Math.floor(Date.now() / 1000),
            owned_by: 'llm-gateway',
          });
        }
      }

      for (const channel of channels) {
        const channelMapping = routerEngine.parseChannelMapping(channel);
        for (const [key, value] of Object.entries(channelMapping)) {
          mappingValues.add(value);
          if (!modelMap.has(key)) {
            modelMap.set(key, {
              id: key,
              object: 'model',
              created: Math.floor(Date.now() / 1000),
              owned_by: channel.name,
            });
          }
        }
      }

      for (const channel of channels) {
        if (channel.default_model && !mappingValues.has(channel.default_model)) {
          if (!modelMap.has(channel.default_model)) {
            modelMap.set(channel.default_model, {
              id: channel.default_model,
              object: 'model',
              created: Math.floor(Date.now() / 1000),
              owned_by: channel.name,
            });
          }
        }
      }

      let models = Array.from(modelMap.values());

      if (req.apiKey && req.apiKey.allowed_models) {
        const allowed = req.apiKey.allowed_models;
        if (!allowed.includes('*')) {
          models = models.filter(m => allowed.includes(m.id));
        }
      }

      return res.json({
        object: 'list',
        data: models,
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
