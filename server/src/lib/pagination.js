const { z } = require('zod');

const positiveInt = (field) =>
  z.coerce
    .number({ invalid_type_error: `${field} must be a positive integer` })
    .int(`${field} must be a positive integer`)
    .positive(`${field} must be a positive integer`);

const paginationSchema = z.object({
  page: positiveInt('page').default(1),
  limit: positiveInt('limit')
    .default(10)
    .transform((val) => Math.min(val, 50)),
});

function parsePagination(query = {}) {
  return paginationSchema.parse(query);
}

module.exports = { parsePagination };
