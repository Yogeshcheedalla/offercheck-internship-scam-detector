const rateLimit = require('express-rate-limit');

// Two buckets: a tight one for login and register (password guessing), and a wider one for the
// rest of the API. Limits are configuration, and are switched off in tests.
function createRateLimiters(config) {
  if (!config.RATE_LIMIT_ENABLED) {
    const pass = (req, res, next) => next();
    return { auth: pass, api: pass };
  }
  const common = {
    windowMs: config.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later' },
  };
  return {
    auth: rateLimit({ ...common, limit: config.RATE_LIMIT_AUTH_MAX }),
    api: rateLimit({ ...common, limit: config.RATE_LIMIT_API_MAX }),
  };
}

module.exports = { createRateLimiters };
