export function createKeysRouter(deps) {
  const { apiKeyDao, logger } = deps;

  return async (req, res) => {
    const method = req.method;
    const id = req.params.id;

    try {
      if (method === 'GET') {
        const keys = apiKeyDao.getAll();
        return res.json({ data: keys });
      }

      if (method === 'POST') {
        const body = req.body;
        if (!body.name) {
          return res.status(400).json({ error: { message: 'name is required' } });
        }
        if (body.rate_limit_rpm !== undefined && body.rate_limit_rpm < 1) {
          return res.status(400).json({ error: { message: 'rate_limit_rpm must be >= 1' } });
        }
        if (body.rate_limit_tpm !== undefined && body.rate_limit_tpm < 1) {
          return res.status(400).json({ error: { message: 'rate_limit_tpm must be >= 1' } });
        }
        const result = apiKeyDao.create(body);
        return res.status(201).json({
          data: {
            id: result.id,
            key_prefix: result.key_prefix,
            fullKey: result.fullKey,
          },
          message: 'Save this API key now. It will not be shown again.',
        });
      }

      if (method === 'DELETE' && id) {
        const deleted = apiKeyDao.delete(id);
        if (!deleted) return res.status(404).json({ error: { message: 'Key not found' } });
        return res.json({ data: { deleted: true } });
      }

      if (method === 'PATCH' && id && (req.originalUrl || req.url).endsWith('/rate')) {
        const { rate_limit_rpm, rate_limit_tpm } = req.body;
        if (rate_limit_rpm < 1 || rate_limit_tpm < 1) {
          return res.status(400).json({ error: { message: 'rate_limit_rpm and rate_limit_tpm must be >= 1' } });
        }
        const key = apiKeyDao.updateRate(id, rate_limit_rpm, rate_limit_tpm);
        if (!key) return res.status(404).json({ error: { message: 'Key not found' } });
        return res.json({ data: key });
      }

      if (method === 'PATCH' && id && (req.originalUrl || req.url).endsWith('/toggle')) {
        const key = apiKeyDao.toggle(id);
        if (!key) return res.status(404).json({ error: { message: 'Key not found' } });
        return res.json({ data: key });
      }

      return res.status(405).json({ error: { message: 'Method not allowed' } });
    } catch (err) {
      logger.error({ err }, 'keys_operation_failed');
      return res.status(500).json({ error: { message: 'Internal error' } });
    }
  };
}
