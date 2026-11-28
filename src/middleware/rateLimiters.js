'use strict';

const { rateLimit } = require('express-rate-limit');
const config = require('../config/env');

function limitHandler(code, message) {
  return (_req, res, _next, options) => {
    res.status(options.statusCode).json({ success: false, error: { code, message } });
  };
}

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: config.isTest ? 10000 : 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler('TOO_MANY_REQUESTS', 'Too many requests. Please slow down.'),
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isTest ? 1000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler('TOO_MANY_REQUESTS', 'Too many attempts. Please try again in a few minutes.'),
});

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.ai.rateLimitPer15Min,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user ? req.user.id : 'anon'}`,
  handler: limitHandler(
    'AI_RATE_LIMITED',
    'You have generated many itineraries recently. Please wait a few minutes and try again.',
  ),
});

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isTest ? 1000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user ? req.user.id : 'anon'}`,
  handler: limitHandler('TOO_MANY_UPLOADS', 'Too many uploads. Please try again in a few minutes.'),
});

module.exports = { apiLimiter, authLimiter, aiLimiter, uploadLimiter };
