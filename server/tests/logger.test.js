const { createLogger } = require('../src/lib/logger');

function capture(fn) {
  const out = [];
  const stdout = jest.spyOn(process.stdout, 'write').mockImplementation((s) => out.push(['out', s]));
  const stderr = jest.spyOn(process.stderr, 'write').mockImplementation((s) => out.push(['err', s]));
  try {
    fn();
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
  return out;
}

describe('logger', () => {
  test('writes one JSON line per event with time, level and message', () => {
    const lines = capture(() => createLogger({ level: 'info' }).info('hello', { a: 1 }));
    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0][1]);
    expect(parsed).toMatchObject({ level: 'info', msg: 'hello', a: 1 });
    expect(typeof parsed.time).toBe('string');
  });
  test('drops events below the configured level', () => {
    const lines = capture(() => {
      const log = createLogger({ level: 'warn' });
      log.debug('no');
      log.info('no');
      log.warn('yes');
    });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0][1]).msg).toBe('yes');
  });
  test('sends warnings and errors to stderr', () => {
    const lines = capture(() => createLogger({ level: 'debug' }).error('boom'));
    expect(lines[0][0]).toBe('err');
  });
  test('silent writes nothing', () => {
    expect(capture(() => createLogger({ level: 'silent' }).error('x'))).toHaveLength(0);
  });
  test('child adds fields to every line', () => {
    const lines = capture(() => createLogger({ level: 'info' }).child({ requestId: 'r1' }).info('m'));
    expect(JSON.parse(lines[0][1]).requestId).toBe('r1');
  });
});
