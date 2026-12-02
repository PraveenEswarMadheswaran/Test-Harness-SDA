'use strict';

const { ValidationError } = require('./errors');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function parsePositiveInt(rawValue, field, fallback, errors) {
  if (rawValue === undefined || rawValue === '') return fallback;
  // Reject arrays (?page=1&page=2), decimals, negatives and non-numeric strings.
  if (typeof rawValue !== 'string' || !/^\d+$/.test(rawValue) || Number(rawValue) < 1) {
    errors.push({ field, message: 'must be a positive integer' });
    return fallback;
  }
  return Number(rawValue);
}

/**
 * Parse and validate ?page and ?limit query parameters.
 * @returns {{ page: number, limit: number }}
 * @throws {ValidationError} when values are invalid or limit exceeds MAX_LIMIT
 */
function parsePagination(query = {}) {
  const errors = [];
  const page = parsePositiveInt(query.page, 'page', DEFAULT_PAGE, errors);
  const limit = parsePositiveInt(query.limit, 'limit', DEFAULT_LIMIT, errors);

  if (limit > MAX_LIMIT) {
    errors.push({ field: 'limit', message: `must be at most ${MAX_LIMIT}` });
  }
  if (errors.length > 0) {
    throw new ValidationError('Invalid pagination parameters', errors);
  }
  return { page, limit };
}

/**
 * Slice an in-memory list into a page. A database-backed store would push
 * offset/limit into the query instead, but the response shape stays the same.
 */
function paginate(items, { page, limit }) {
  const total = items.length;
  const start = (page - 1) * limit;
  return {
    data: items.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

module.exports = { parsePagination, paginate, DEFAULT_LIMIT, MAX_LIMIT };
