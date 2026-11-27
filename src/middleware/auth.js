'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

function extractToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token;
}

function verify(token) {
  const payload = jwt.verify(token, config.auth.jwtSecret, { algorithms: ['HS256'] });
  const id = Number(payload.sub);
  if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid subject');
  return { id, email: payload.email };
}

function requireAuth(req, _res, next) {
  const token = extractToken(req);
  if (!token) return next(ApiError.unauthorized());
  try {
    req.user = verify(token);
    return next();
  } catch (err) {
    const message = err.name === 'TokenExpiredError'
      ? 'Your session has expired. Please log in again.'
      : 'Invalid authentication token';
    return next(new ApiError(401, err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN', message));
  }
}

function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (token) {
    try {
      req.user = verify(token);
    } catch (_) {
      req.user = undefined;
    }
  }
  next();
}

function signToken(user) {
  return jwt.sign({ email: user.email }, config.auth.jwtSecret, {
    subject: String(user.id),
    expiresIn: config.auth.jwtExpiresIn,
    algorithm: 'HS256',
  });
}

module.exports = { requireAuth, optionalAuth, signToken };
