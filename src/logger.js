'use strict';

/**
 * Minimal structured JSON logger (one JSON object per line), with no external dependencies.
 * Output is suitable for log collectors such as Fluent Bit, CloudWatch or Stackdriver.
 */

const LEVEL_VALUES = Object.freeze({ silent: 0, error: 1, warn: 2, info: 3, debug: 4 });

/** Convert Error instances into plain objects so they survive JSON.stringify. */
function serializeFields(fields) {
  const output = {};
  for (const [key, value] of Object.entries(fields)) {
    output[key] = value instanceof Error
      ? { name: value.name, message: value.message, stack: value.stack }
      : value;
  }
  return output;
}

function safeStringify(entry) {
  try {
    return JSON.stringify(entry);
  } catch {
    // Circular structures or BigInts: keep the essentials rather than dropping the log line.
    return JSON.stringify({
      timestamp: entry.timestamp,
      level: entry.level,
      message: entry.message,
      logError: 'Failed to serialise log fields',
    });
  }
}

/**
 * @param {object} [options]
 * @param {string} [options.level='info'] minimum level to emit
 * @param {{ write(chunk: string): unknown }} [options.stream=process.stdout] destination
 * @param {object} [options.base] fields added to every entry (e.g. service name)
 */
function createLogger({ level = 'info', stream = process.stdout, base = {} } = {}) {
  const threshold = LEVEL_VALUES[level] ?? LEVEL_VALUES.info;

  function write(entryLevel, message, fields = {}) {
    if (LEVEL_VALUES[entryLevel] > threshold) return;
    const entry = {
      timestamp: new Date().toISOString(),
      level: entryLevel,
      message,
      ...base,
      ...serializeFields(fields),
    };
    stream.write(`${safeStringify(entry)}\n`);
  }

  return {
    level,
    error: (message, fields) => write('error', message, fields),
    warn: (message, fields) => write('warn', message, fields),
    info: (message, fields) => write('info', message, fields),
    debug: (message, fields) => write('debug', message, fields),
    /** Create a logger that adds extra fields to every entry. */
    child: (fields) => createLogger({ level, stream, base: { ...base, ...fields } }),
  };
}

module.exports = { createLogger, LEVEL_VALUES };
