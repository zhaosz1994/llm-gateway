import { createServer } from './src/server.js';

const { config, logger, listen, shutdown } = createServer();

const PORT = config.server.port || parseInt(process.env.PORT || '3200', 10);
const HOST = config.server.host || '0.0.0.0';

listen(PORT, HOST, () => {
  logger.info({ port: PORT, host: HOST }, 'server_started');
  console.log(`[LLM Gateway] Server running on http://${HOST}:${PORT}`);
  console.log(`[LLM Gateway] Dashboard: http://localhost:${PORT}/dashboard/`);
});

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
