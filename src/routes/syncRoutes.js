'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const syncV = require("../validators/syncValidators");
const { sync } = require("../controllers/miscControllers");

const router = Router();

router.post(
  "/sync/push",
  requireAuth,
  validate({ body: syncV.push }),
  sync.push,
);
router.get(
  "/sync/pull",
  requireAuth,
  validate({ query: syncV.pullQuery }),
  sync.pull,
);

module.exports = router;