'use strict';

/**
 * Store factory and interface contract.
 *
 * Services depend only on this interface, so a database-backed store (Postgres, MongoDB, ...)
 * can replace the in-memory one without touching business logic.
 *
 * A store exposes four collections - users, projects, tasks, comments - each with:
 *   insert(doc)              -> Promise<record>          (assigns `id` if absent)
 *   findById(id)             -> Promise<record | null>
 *   findOne(filter)          -> Promise<record | null>
 *   find(filter)             -> Promise<record[]>         (insertion / creation order)
 *   count(filter)            -> Promise<number>
 *   update(id, changes)      -> Promise<record | null>    (shallow merge)
 *   delete(id)               -> Promise<boolean>
 *   deleteMany(filter)       -> Promise<number>
 *
 * plus store-level methods:
 *   isReady()                -> Promise<boolean>          (used by GET /ready)
 *   close()                  -> Promise<void>             (graceful shutdown)
 *
 * `filter` is a plain object: scalar fields match by equality, array fields by membership.
 * Inserting a duplicate value into a unique field must reject with DuplicateKeyError.
 */

const { createMemoryStore } = require('./memoryStore');
const { DuplicateKeyError } = require('./errors');

function createStore(type = 'memory') {
  switch (type) {
    case 'memory':
      return createMemoryStore();
    default:
      throw new Error(`Unsupported store type "${type}"`);
  }
}

module.exports = { createStore, DuplicateKeyError };
