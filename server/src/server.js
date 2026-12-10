const mongoose = require('mongoose');
const { config } = require('./config');
const { createLogger } = require('./lib/logger');
const { createApp } = require('./app');

const logger = createLogger({ level: config.LOG_LEVEL });
const app = createApp({ config, logger });

async function start() {
  await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  logger.info('mongo connected');
  const server = app.listen(config.PORT, () => logger.info('api listening', { port: config.PORT }));

  const shutdown = async (signal) => {
    logger.info('shutting down', { signal });
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  logger.error('startup failed', { message: err.message });
  process.exit(1);
});
