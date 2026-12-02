'use strict';

/**
 * Tiny declarative validator, kept in-house to avoid a schema-library dependency.
 *
 * A schema maps field names to rules:
 *   type        'string' | 'number' | 'integer' | 'boolean' | 'date' (ISO-8601 string)
 *   required    field must be present (ignored in partial mode)
 *   nullable    null is an accepted value
 *   default     value used when the field is absent (ignored in partial mode)
 *   trim        trim strings before the other checks run
 *   minLength / maxLength, pattern (+ patternMessage), enum, min / max
 *
 * Unknown fields are stripped from the output.
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

const TYPE_CHECKS = {
  string: (v) => typeof v === 'string',
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  integer: (v) => Number.isInteger(v),
  boolean: (v) => typeof v === 'boolean',
  date: (v) => typeof v === 'string' && ISO_DATE.test(v) && !Number.isNaN(Date.parse(v)),
};

function checkRules(field, value, rules, errors) {
  if (typeof value === 'string') {
    if (rules.minLength !== undefined && value.length < rules.minLength) {
      errors.push({ field, message: `must be at least ${rules.minLength} characters` });
    }
    if (rules.maxLength !== undefined && value.length > rules.maxLength) {
      errors.push({ field, message: `must be at most ${rules.maxLength} characters` });
    }
    if (rules.pattern && !rules.pattern.test(value)) {
      errors.push({ field, message: rules.patternMessage || 'has an invalid format' });
    }
  }
  if (typeof value === 'number') {
    if (rules.min !== undefined && value < rules.min) {
      errors.push({ field, message: `must be at least ${rules.min}` });
    }
    if (rules.max !== undefined && value > rules.max) {
      errors.push({ field, message: `must be at most ${rules.max}` });
    }
  }
  if (rules.enum && !rules.enum.includes(value)) {
    errors.push({ field, message: `must be one of: ${rules.enum.join(', ')}` });
  }
}

/**
 * @param {object} schema
 * @param {unknown} input
 * @param {{ partial?: boolean }} [options] partial=true for PATCH-style updates
 * @returns {{ value: object, errors: Array<{ field: string, message: string }> }}
 */
function validateSchema(schema, input, { partial = false } = {}) {
  const errors = [];
  const value = {};

  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { value, errors: [{ field: '(root)', message: 'must be a JSON object' }] };
  }

  for (const [field, rules] of Object.entries(schema)) {
    let fieldValue = input[field];

    if (fieldValue === undefined) {
      if (partial) continue;
      if (rules.required) errors.push({ field, message: 'is required' });
      else if (rules.default !== undefined) value[field] = rules.default;
      continue;
    }

    if (fieldValue === null) {
      if (rules.nullable) value[field] = null;
      else errors.push({ field, message: 'must not be null' });
      continue;
    }

    if (rules.trim && typeof fieldValue === 'string') fieldValue = fieldValue.trim();

    const typeCheck = TYPE_CHECKS[rules.type];
    if (!typeCheck) throw new Error(`Unknown schema type "${rules.type}" for field "${field}"`);
    if (!typeCheck(fieldValue)) {
      const expected = rules.type === 'date' ? 'a valid ISO-8601 date' : `of type ${rules.type}`;
      errors.push({ field, message: `must be ${expected}` });
      continue;
    }

    const errorCountBefore = errors.length;
    checkRules(field, fieldValue, rules, errors);
    if (errors.length === errorCountBefore) value[field] = fieldValue;
  }

  if (partial && errors.length === 0 && Object.keys(value).length === 0) {
    errors.push({ field: '(root)', message: 'at least one updatable field must be provided' });
  }

  return { value, errors };
}

module.exports = { validateSchema };
