'use strict';

const { parsePagination, paginate, DEFAULT_LIMIT, MAX_LIMIT } = require('../../../src/utils/pagination');
const { ValidationError } = require('../../../src/utils/errors');

describe('parsePagination', () => {
  it('returns defaults when no parameters are given', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: DEFAULT_LIMIT });
    expect(parsePagination()).toEqual({ page: 1, limit: DEFAULT_LIMIT });
  });

  it('parses valid numeric strings', () => {
    expect(parsePagination({ page: '3', limit: '50' })).toEqual({ page: 3, limit: 50 });
  });

  it('accepts the maximum limit', () => {
    expect(parsePagination({ limit: String(MAX_LIMIT) }).limit).toBe(100);
  });

  it('rejects a limit above the maximum', () => {
    expect(() => parsePagination({ limit: '101' })).toThrow(ValidationError);
    try {
      parsePagination({ limit: '101' });
    } catch (err) {
      expect(err.details).toEqual([{ field: 'limit', message: 'must be at most 100' }]);
    }
  });

  it.each([
    [{ page: '0' }],
    [{ page: '-1' }],
    [{ page: 'abc' }],
    [{ limit: '2.5' }],
    [{ page: ['1', '2'] }],
  ])('rejects invalid input %j', (query) => {
    expect(() => parsePagination(query)).toThrow(ValidationError);
  });
});

describe('paginate', () => {
  const items = Array.from({ length: 25 }, (_, i) => i + 1);

  it('returns the requested page with metadata', () => {
    expect(paginate(items, { page: 2, limit: 10 })).toEqual({
      data: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
      pagination: { page: 2, limit: 10, total: 25, totalPages: 3 },
    });
  });

  it('returns a partial last page', () => {
    expect(paginate(items, { page: 3, limit: 10 }).data).toEqual([21, 22, 23, 24, 25]);
  });

  it('returns an empty page beyond the end', () => {
    const result = paginate(items, { page: 10, limit: 10 });
    expect(result.data).toEqual([]);
    expect(result.pagination.total).toBe(25);
  });

  it('handles an empty list', () => {
    expect(paginate([], { page: 1, limit: 20 }).pagination).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
  });
});
