'use strict';

/** Raised by a store when a unique constraint would be violated. */
class DuplicateKeyError extends Error {
  constructor(field) {
    super(`Duplicate value for unique field "${field}"`);
    this.name = 'DuplicateKeyError';
    this.field = field;
  }
}

module.exports = { DuplicateKeyError };
