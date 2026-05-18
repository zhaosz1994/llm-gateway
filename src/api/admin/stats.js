export function createStatsRouter(deps) {
  const { logDao } = deps;

  return async (req, res) => {
    try {
      const fullPath = req.originalUrl || req.url;
      const statsMatch = fullPath.match(/\/stats\/?(\w*)/);
      const subPath = statsMatch ? statsMatch[1] : '';

      if (subPath === 'overview' || subPath === '') {
        const overview = logDao.getOverview();
        return res.json({ data: overview });
      }

      if (subPath === 'timeline') {
        const { granularity, range } = req.query;
        const timeline = logDao.getTimeline(granularity || 'hour', range || '24h');
        return res.json({ data: timeline });
      }

      if (subPath === 'channels') {
        const channelStats = logDao.getChannelStats();
        return res.json({ data: channelStats });
      }

      if (subPath === 'latency') {
        const latencyStats = logDao.getLatencyStats();
        return res.json({ data: latencyStats });
      }

      return res.status(404).json({ error: { message: 'Unknown stats endpoint' } });
    } catch (err) {
      return res.status(500).json({ error: { message: err.message } });
    }
  };
}
