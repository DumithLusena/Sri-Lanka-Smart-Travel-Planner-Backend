'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiters');

const authV = require('../validators/authValidators');
const auth = require('../controllers/authController');

const router = Router();

router.post(
  '/register',
  authLimiter,
  validate({ body: authV.register }),
  auth.register,
);

router.post(
  '/login',
  authLimiter,
  validate({ body: authV.login }),
  auth.login,
);

router.get('/me', requireAuth, auth.me);

module.exports = router;