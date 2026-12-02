'use strict';

const { validateSchema } = require('../utils/validator');
const { ValidationError } = require('../utils/errors');

/**
 * Validate req[source] against a schema. Cleaned values (trimmed, defaults applied,
 * unknown fields removed) are exposed as req.validated[source].
 *
 * @param {object} schema
 * @param {{ source?: 'body' | 'query' | 'params', partial?: boolean }} [options]
 */
function validate(schema, { source = 'body', partial = false } = {}) {
  return function validateRequest(req, _res, next) {
    const { value, errors } = validateSchema(schema, req[source], { partial });
    if (errors.length > 0) {
      return next(new ValidationError('Validation failed', errors));
    }
    req.validated = { ...req.validated, [source]: value };
    return next();
  };
}

module.exports = { validate };
