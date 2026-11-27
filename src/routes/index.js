'use strict';

const { Router } = require("express");
const { requireAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { authLimiter} = require("../middleware/rateLimiters");
const db = require("../config/database");
const authV = require("../validators/authValidators");
const auth = require("../controllers/authController");
const users = require("../controllers/userController");

const router = Router();

router.get('/health', async (_req, res) => {
  let database = 'up';
  try {
    await db.ping();
  } catch (_) {
    database = 'down';
  }
  res.status(database === 'up' ? 200 : 503).json({
    success: database === 'up',
    data: { status: database === 'up' ? 'ok' : 'degraded', database, time: new Date().toISOString() },
  });
});

// Auth routes
router.post(
  "/auth/register",
  authLimiter,
  validate({ body: authV.register }),
  auth.register,
);

router.post(
  "/auth/login",
  authLimiter,
  validate({ body: authV.login }),
  auth.login,
);

router.get("/auth/me", requireAuth, auth.me);

// User routes
router.get("/users/me", requireAuth, users.getProfile);

router.put(
  "/users/me",
  requireAuth,
  validate({ body: authV.updateProfile }),
  users.updateProfile,
);

router.put(
  "/users/me/password",
  requireAuth,
  validate({ body: authV.changePassword }),
  users.changePassword,
);

module.exports = router;