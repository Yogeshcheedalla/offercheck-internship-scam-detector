const { ZodError } = require('zod');

// One place that turns every failure into the same JSON shape. The client always gets
// { error, details? }, and never a stack trace.
module.exports = function errorHandler(logger) {
  // Express recognises an error handler by its four parameters, so _next has to stay.
  return function handleError(err, req, res, _next) {
    if (err instanceof ZodError) {
      return res.status(400).json({
        error: 'Validation failed',
        details: err.issues.map((i) => ({ field: i.path.join('.') || '(body)', message: i.message })),
      });
    }
    // express.json() throws these two before any route runs.
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large' });
    }
    if (err.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid id' });
    }
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Already exists' });
    }
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    logger.error('unhandled error', { requestId: req.id, message: err.message, stack: err.stack });
    return res.status(500).json({ error: 'Internal server error' });
  };
};
