'use strict';

const { createLogger } = require('../../src/logger');

/** In-memory stream that collects parsed JSON log lines. */
function createCaptureStream() {
  const lines = [];
  return {
    lines,
    write(chunk) {
      lines.push(JSON.parse(chunk));
    },
  };
}

describe('logger', () => {
  it('writes structured JSON entries with timestamp, level and message', () => {
    const stream = createCaptureStream();
    createLogger({ level: 'info', stream }).info('hello', { userId: 'u1' });

    expect(stream.lines).toHaveLength(1);
    const [entry] = stream.lines;
    expect(entry).toMatchObject({ level: 'info', message: 'hello', userId: 'u1' });
    expect(new Date(entry.timestamp).toISOString()).toBe(entry.timestamp);
  });

  it('suppresses entries below the configured level', () => {
    const stream = createCaptureStream();
    const logger = createLogger({ level: 'warn', stream });
    logger.debug('d');
    logger.info('i');
    logger.warn('w');
    logger.error('e');
    expect(stream.lines.map((l) => l.level)).toEqual(['warn', 'error']);
  });

  it('emits nothing when silent', () => {
    const stream = createCaptureStream();
    const logger = createLogger({ level: 'silent', stream });
    logger.error('should not appear');
    expect(stream.lines).toHaveLength(0);
  });

  it('serialises Error objects including the stack', () => {
    const stream = createCaptureStream();
    createLogger({ level: 'error', stream }).error('failed', { err: new Error('boom') });
    expect(stream.lines[0].err).toMatchObject({ name: 'Error', message: 'boom' });
    expect(stream.lines[0].err.stack).toContain('boom');
  });

  it('child loggers inherit level and add base fields', () => {
    const stream = createCaptureStream();
    const child = createLogger({ level: 'info', stream, base: { service: 'svc' } }).child({ requestId: 'r1' });
    child.debug('hidden');
    child.info('visible');
    expect(stream.lines).toEqual([expect.objectContaining({ service: 'svc', requestId: 'r1', message: 'visible' })]);
  });

  it('still logs when fields cannot be serialised', () => {
    const stream = createCaptureStream();
    const circular = {};
    circular.self = circular;
    createLogger({ level: 'info', stream }).info('circular', { circular });
    expect(stream.lines[0]).toMatchObject({ message: 'circular', logError: expect.any(String) });
  });
});
