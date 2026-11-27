'use strict';

const ApiError = require('../utils/ApiError');
const config = require('../config/env');

function notFound(req, _res, next) {
  next(new ApiError(404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
}

function mapDatabaseError(err) {
  switch (err.code) {
    case 'ER_DUP_ENTRY':
      return ApiError.conflict('A record with the same unique value already exists');
    case 'ER_NO_REFERENCED_ROW_2':
    case 'ER_NO_REFERENCED_ROW':
      return ApiError.badRequest('A referenced record does not exist');
    case 'ER_CHECK_CONSTRAINT_VIOLATED':
      return ApiError.badRequest('A value violates a data constraint');
    case 'ECONNREFUSED':
    case 'PROTOCOL_CONNECTION_LOST':
    case 'ER_ACCESS_DENIED_ERROR':
    case 'ER_BAD_DB_ERROR':
      return new ApiError(503, 'DATABASE_UNAVAILABLE', 'The database is currently unavailable');
    default:
      return null;
  }
}

function errorHandler(err, req, res, _next) {
  let apiError = err instanceof ApiError ? err : mapDatabaseError(err);

  if (!apiError && err.type === 'entity.parse.failed') {
    apiError = ApiError.badRequest('Malformed JSON body');
  }
  if (!apiError && err.type === 'entity.too.large') {
    apiError = new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }
  if (!apiError) {
    apiError = new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred');
  }

  if (apiError.status >= 500 && !config.isTest) {
    if (err instanceof ApiError) console.warn(`[${req.method} ${req.originalUrl}] ${err.code}: ${err.message}`);
    else console.error(`[${req.method} ${req.originalUrl}]`, err);
  }

  if (apiError.retryAfterSeconds) {
    res.set('Retry-After', String(apiError.retryAfterSeconds));
  }

  const body = { success: false, error: { code: apiError.code, message: apiError.message } };
  if (apiError.details !== undefined) body.error.details = apiError.details;
  res.status(apiError.status).json(body);
}

module.exports = { notFound, errorHandler, mapDatabaseError };
