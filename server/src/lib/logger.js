// A deliberately small JSON logger. One line per event, no dependencies, easy to explain:
// every log has a time, a level, a message and optional fields such as a request id.
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

function createLogger({ level = 'info', base = {} } = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info;
  const emit = (lvl, msg, extra) => {
    if (LEVELS[lvl] < threshold) return;
    const line = `${JSON.stringify({ time: new Date().toISOString(), level: lvl, msg, ...base, ...extra })}\n`;
    if (lvl === 'warn' || lvl === 'error') process.stderr.write(line);
    else process.stdout.write(line);
  };
  return {
    debug: (msg, extra) => emit('debug', msg, extra),
    info: (msg, extra) => emit('info', msg, extra),
    warn: (msg, extra) => emit('warn', msg, extra),
    error: (msg, extra) => emit('error', msg, extra),
    child: (extra) => createLogger({ level, base: { ...base, ...extra } }),
  };
}

const silentLogger = createLogger({ level: 'silent' });

module.exports = { createLogger, silentLogger, LEVELS };
