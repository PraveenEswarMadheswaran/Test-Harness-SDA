'use strict';

const { validateSchema } = require('../../../src/utils/validator');
const schemas = require('../../../src/utils/schemas');

describe('validateSchema', () => {
  const schema = {
    name: { type: 'string', required: true, trim: true, minLength: 2, maxLength: 5 },
    age: { type: 'integer', min: 0, max: 150 },
    score: { type: 'number' },
    active: { type: 'boolean', default: true },
    color: { type: 'string', enum: ['red', 'blue'] },
    code: { type: 'string', pattern: /^[A-Z]+$/, patternMessage: 'must be uppercase letters' },
    note: { type: 'string', nullable: true },
    due: { type: 'date' },
  };

  it('accepts valid input, trims strings, applies defaults and strips unknown fields', () => {
    const { value, errors } = validateSchema(schema, { name: '  Ann ', age: 30, extra: 'x' });
    expect(errors).toEqual([]);
    expect(value).toEqual({ name: 'Ann', age: 30, active: true });
  });

  it('reports missing required fields', () => {
    const { errors } = validateSchema(schema, {});
    expect(errors).toEqual([{ field: 'name', message: 'is required' }]);
  });

  it('reports type mismatches', () => {
    const { errors } = validateSchema(schema, { name: 'Ann', age: 1.5, score: 'high', active: 'yes' });
    expect(errors.map((e) => e.field)).toEqual(['age', 'score', 'active']);
    expect(errors[0].message).toBe('must be of type integer');
  });

  it('enforces string length, pattern and enum rules', () => {
    const { errors } = validateSchema(schema, { name: 'A', color: 'green', code: 'abc' });
    expect(errors).toEqual([
      { field: 'name', message: 'must be at least 2 characters' },
      { field: 'color', message: 'must be one of: red, blue' },
      { field: 'code', message: 'must be uppercase letters' },
    ]);
  });

  it('enforces numeric min/max and maxLength', () => {
    const { errors } = validateSchema(schema, { name: 'Toolong', age: -1 });
    expect(errors).toEqual([
      { field: 'name', message: 'must be at most 5 characters' },
      { field: 'age', message: 'must be at least 0' },
    ]);
    expect(validateSchema(schema, { name: 'Ann', age: 151 }).errors[0].message).toBe('must be at most 150');
  });

  it('handles nullable and non-nullable fields', () => {
    expect(validateSchema(schema, { name: 'Ann', note: null }).value.note).toBeNull();
    expect(validateSchema(schema, { name: null }).errors).toEqual([{ field: 'name', message: 'must not be null' }]);
  });

  it('validates ISO-8601 dates', () => {
    expect(validateSchema(schema, { name: 'Ann', due: '2026-12-31' }).errors).toEqual([]);
    expect(validateSchema(schema, { name: 'Ann', due: '2026-12-31T10:00:00Z' }).errors).toEqual([]);
    expect(validateSchema(schema, { name: 'Ann', due: '31/12/2026' }).errors[0].message)
      .toBe('must be a valid ISO-8601 date');
    expect(validateSchema(schema, { name: 'Ann', due: '2026-13-45' }).errors).toHaveLength(1);
  });

  it('rejects non-object input', () => {
    for (const input of [null, [], 'text', 42]) {
      expect(validateSchema(schema, input).errors).toEqual([{ field: '(root)', message: 'must be a JSON object' }]);
    }
  });

  it('partial mode ignores required/defaults but requires at least one field', () => {
    expect(validateSchema(schema, { age: 5 }, { partial: true })).toEqual({ value: { age: 5 }, errors: [] });
    expect(validateSchema(schema, {}, { partial: true }).errors[0].message)
      .toBe('at least one updatable field must be provided');
  });

  it('throws on an unknown schema type (programmer error)', () => {
    expect(() => validateSchema({ x: { type: 'uuid' } }, { x: 'a' })).toThrow(/Unknown schema type/);
  });

  it('register schema rejects invalid emails and short passwords', () => {
    const { errors } = validateSchema(schemas.register, { email: 'not-an-email', password: 'short', name: 'N' });
    expect(errors).toEqual([
      { field: 'email', message: 'must be a valid email address' },
      { field: 'password', message: 'must be at least 8 characters' },
    ]);
  });

  it('task schema applies sensible defaults', () => {
    const { value, errors } = validateSchema(schemas.task, { title: 'Write tests' });
    expect(errors).toEqual([]);
    expect(value).toEqual({
      title: 'Write tests', description: '', status: 'todo', priority: 'medium', dueDate: null, assigneeId: null,
    });
  });
});
