"use strict";

const { Router } = require("express");
const { requireAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { uploadLimiter } = require('../middleware/rateLimiters');
const { avatarUpload } = require('../middleware/upload');

const authV = require("../validators/authValidators");
const users = require("../controllers/userController");

const router = Router();

router.get("/users/me", requireAuth, users.getProfile);
router.delete("/users/me", requireAuth, users.deleteAccount);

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

router.post(
  "/users/me/avatar",
  requireAuth,
  uploadLimiter,
  avatarUpload,
  users.uploadAvatar,
);

router.delete("/users/me/avatar", requireAuth, users.deleteAvatar);

module.exports = router;
