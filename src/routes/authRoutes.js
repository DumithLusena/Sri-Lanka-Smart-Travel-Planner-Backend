'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { authLimiter, uploadLimiter } = require('../middleware/rateLimiters');
const { optionalAvatarUpload } = require('../middleware/upload');

const authV = require('../validators/authValidators');
const auth = require('../controllers/authController');

const router = Router();

router.post(
  '/register',
  authLimiter,
  uploadLimiter,
  optionalAvatarUpload,
  validate({ body: authV.register }),
  auth.register,
);

router.post(
  '/login',
  authLimiter,
  validate({ body: authV.login }),
  auth.login,
);

router.post(
  '/forgot-password',
  authLimiter,
  validate({ body: authV.forgotPassword }),
  auth.forgotPassword,
);

router.post(
  '/verify-reset-code',
  authLimiter,
  validate({ body: authV.verifyResetCode }),
  auth.verifyResetCode,
);

router.post(
  '/reset-password',
  authLimiter,
  validate({ body: authV.resetPassword }),
  auth.resetPassword,
);

router.get('/me', requireAuth, auth.me);

module.exports = router;