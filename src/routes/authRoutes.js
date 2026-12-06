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

router.get('/me', requireAuth, auth.me);

module.exports = router;