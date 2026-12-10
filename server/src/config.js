// Configuration is read once, validated, and frozen. If something is missing or malformed the
// process refuses to start with a message that names the variable, instead of failing later
// with a confusing runtime error.
require('dotenv').config({ quiet: true });
const { z } = require('zod');

// z.coerce.boolean() would turn the string "false" into true, so booleans are parsed explicitly.
const boolFromEnv = z.enum(['true', 'false'], { message: 'must be "true" or "false"' }).transform((v) => v === 'true');

const configSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    MONGO_URI: z.string().trim().min(1).optional(),
    JWT_SECRET: z.string().min(16, 'must be at least 16 characters'),
    JWT_EXPIRES_IN: z.string().min(1).default('7d'),
    CLIENT_ORIGIN: z.string().min(1).default('http://localhost:5173'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
    RATE_LIMIT_ENABLED: boolFromEnv.default(true),
    RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
    RATE_LIMIT_AUTH_MAX: z.coerce.number().int().min(1).max(10000).default(10),
    RATE_LIMIT_API_MAX: z.coerce.number().int().min(1).max(100000).default(300),
    TRUST_PROXY: boolFromEnv.default(false),
    BODY_LIMIT: z.string().min(2).default('100kb'),
  })
  .superRefine((cfg, ctx) => {
    if (cfg.NODE_ENV !== 'test' && !cfg.MONGO_URI) {
      ctx.addIssue({ code: 'custom', path: ['MONGO_URI'], message: 'is required' });
    }
  });

function loadConfig(env = process.env) {
  const parsed = configSchema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join(', ');
    throw new Error(`Invalid configuration: ${details}`);
  }
  return Object.freeze(parsed.data);
}

module.exports = { loadConfig, configSchema, config: loadConfig() };
