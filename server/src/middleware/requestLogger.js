const { randomUUID } = require('node:crypto');

// Gives every request an id (reusing the caller's x-request-id when present), returns it in the
// response header, and logs one line when the response finishes, including how long it took.
module.exports = function requestLogger(logger) {
  return function logRequest(req, res, next) {
    const startedAt = process.hrtime.bigint();
    req.id = req.get('x-request-id') || randomUUID();
    res.setHeader('x-request-id', req.id);
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - startedAt) / 1e6;
      logger.info('request', {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        ms: Math.round(ms * 10) / 10,
      });
    });
    next();
  };
};
