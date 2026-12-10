const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { config: defaultConfig } = require('./config');
const { createLogger } = require('./lib/logger');
const requestLogger = require('./middleware/requestLogger');
const errorHandler = require('./middleware/errorHandler');
const { createRateLimiters } = require('./middleware/rateLimit');
const authRoutes = require('./routes/auth');
const checkRoutes = require('./routes/checks');
const reportRoutes = require('./routes/reports');

function createApp({ config = defaultConfig, logger = createLogger({ level: defaultConfig.LOG_LEVEL }) } = {}) {
  const app = express();
  const limiters = createRateLimiters(config);

  app.set('trust proxy', config.TRUST_PROXY ? 1 : false);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.CLIENT_ORIGIN }));
  app.use(express.json({ limit: config.BODY_LIMIT }));
  app.use(requestLogger(logger));

  app.get('/api/health', (req, res) =>
    res.json({
      ok: true,
      uptimeSeconds: Math.round(process.uptime()),
      db: mongoose.connection.readyState === 1 ? 'up' : 'down',
    })
  );
  app.use('/api/auth', limiters.auth, authRoutes);
  app.use('/api/checks', limiters.api, checkRoutes);
  app.use('/api/reports', limiters.api, reportRoutes);

  // In production the built React app is served by this same server, so there is one URL to deploy.
  // In development Vite serves the frontend and proxies /api here instead.
  const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler(logger));
  return app;
}

module.exports = { createApp };
