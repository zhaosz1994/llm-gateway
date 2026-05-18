export function createLogsRouter(deps) {
  const { logDao } = deps;

  return async (req, res) => {
    try {
      const id = req.params.id;
      if (id) {
        const log = logDao.getById(id);
        if (!log) {
          return res.status(404).json({ error: { message: 'Log not found' } });
        }
        return res.json({ data: log });
      }

      const { channel, status, from, to, page, limit } = req.query;
      const result = logDao.query({ channel, status, from, to, page: parseInt(page) || 1, limit: parseInt(limit) || 50 });
      return res.json(result);
    } catch (err) {
      return res.status(500).json({ error: { message: err.message } });
    }
  };
}
