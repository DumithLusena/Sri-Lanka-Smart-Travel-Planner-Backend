"use strict";

const { Router } = require("express");
const { requireAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const authV = require("../validators/authValidators");
const users = require("../controllers/userController");

const router = Router();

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