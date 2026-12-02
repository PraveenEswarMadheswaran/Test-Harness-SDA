'use strict';

const { randomUUID } = require('node:crypto');
const { DuplicateKeyError } = require('./errors');

/**
 * Filter semantics (deliberately simple so they map onto SQL / Mongo later):
 *   - every key in the filter must match
 *   - scalar fields match by strict equality
 *   - array fields match when they contain the filter value
 */
function matches(record, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    const actual = record[key];
    return Array.isArray(actual) ? actual.includes(expected) : actual === expected;
  });
}

/**
 * An async, Map-backed collection. Records are deep-cloned on the way in and out so
 * callers can never mutate stored state by accident (just like a real database).
 * Iteration order is insertion order.
 */
class MemoryCollection {
  /** @param {{ unique?: string[] }} [options] fields that must be unique (like a unique index) */
  constructor({ unique = [] } = {}) {
    this._records = new Map();
    this._unique = unique;
  }

  _assertUnique(candidate, ignoreId) {
    for (const field of this._unique) {
      if (candidate[field] === undefined) continue;
      for (const record of this._records.values()) {
        if (record.id !== ignoreId && record[field] === candidate[field]) {
          throw new DuplicateKeyError(field);
        }
      }
    }
  }

  async insert(doc) {
    const record = { ...structuredClone(doc), id: doc.id || randomUUID() };
    if (this._records.has(record.id)) throw new DuplicateKeyError('id');
    this._assertUnique(record);
    this._records.set(record.id, record);
    return structuredClone(record);
  }

  async findById(id) {
    const record = this._records.get(id);
    return record ? structuredClone(record) : null;
  }

  async findOne(filter = {}) {
    for (const record of this._records.values()) {
      if (matches(record, filter)) return structuredClone(record);
    }
    return null;
  }

  async find(filter = {}) {
    return [...this._records.values()]
      .filter((record) => matches(record, filter))
      .map((record) => structuredClone(record));
  }

  async count(filter = {}) {
    return [...this._records.values()].filter((record) => matches(record, filter)).length;
  }

  /** Shallow-merge changes into an existing record. Returns the updated record or null. */
  async update(id, changes) {
    const existing = this._records.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...structuredClone(changes), id };
    this._assertUnique(updated, id);
    this._records.set(id, updated);
    return structuredClone(updated);
  }

  async delete(id) {
    return this._records.delete(id);
  }

  async deleteMany(filter = {}) {
    let deleted = 0;
    for (const [id, record] of this._records) {
      if (matches(record, filter)) {
        this._records.delete(id);
        deleted += 1;
      }
    }
    return deleted;
  }

  async clear() {
    this._records.clear();
  }
}

function createMemoryStore() {
  const collections = {
    users: new MemoryCollection({ unique: ['email'] }),
    projects: new MemoryCollection(),
    tasks: new MemoryCollection(),
    comments: new MemoryCollection(),
  };

  return {
    ...collections,
    /** Readiness hook: a DB-backed store would ping its connection here. */
    async isReady() {
      return true;
    },
    async close() {
      await Promise.all(Object.values(collections).map((collection) => collection.clear()));
    },
  };
}

module.exports = { createMemoryStore, MemoryCollection, matches };
