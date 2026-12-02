'use strict';

const {
  AppError, ValidationError, UnauthorizedError, ForbiddenError, NotFoundError, ConflictError,
} = require('../../../src/utils/errors');
const { asyncHandler } = require('../../../src/utils/asyncHandler');

describe('error classes', () => {
  it.each([
    [ValidationError, 400, 'VALIDATION_ERROR'],
    [UnauthorizedError, 401, 'UNAUTHORIZED'],
    [ForbiddenError, 403, 'FORBIDDEN'],
    [NotFoundError, 404, 'NOT_FOUND'],
    [ConflictError, 409, 'CONFLICT'],
  ])('%p carries status %i and code %s', (ErrorClass, status, code) => {
    const err = new ErrorClass();
    expect(err).toBeInstanceOf(AppError);
    expect(err).toBeInstanceOf(Error);
    expect(err.status).toBe(status);
    expect(err.code).toBe(code);
    expect(err.name).toBe(ErrorClass.name);
    expect(err.message).toEqual(expect.any(String));
  });

  it('only attaches details when provided', () => {
    expect(new ValidationError('bad')).not.toHaveProperty('details');
    expect(new ValidationError('bad', [{ field: 'x', message: 'y' }]).details).toHaveLength(1);
  });
});

describe('asyncHandler', () => {
  it('forwards rejected promises to next()', async () => {
    const error = new Error('async failure');
    const next = jest.fn();
    await asyncHandler(async () => { throw error; })({}, {}, next);
    expect(next).toHaveBeenCalledWith(error);
  });

  it('does not call next() when the handler succeeds', async () => {
    const next = jest.fn();
    await asyncHandler(async () => 'ok')({}, {}, next);
    expect(next).not.toHaveBeenCalled();
  });
});
