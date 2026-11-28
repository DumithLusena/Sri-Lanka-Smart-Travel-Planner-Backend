'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const destV = require("../validators/destinationValidators");
const { saved } = require("../controllers/miscControllers");

const router = Router();

router.get("/saved", requireAuth, saved.list);
router.put(
  "/saved/:destinationId",
  requireAuth,
  validate({ params: destV.destinationIdParam }),
  saved.save,
);
router.post(
  "/saved/:destinationId",
  requireAuth,
  validate({ params: destV.destinationIdParam }),
  saved.save,
);
router.delete(
  "/saved/:destinationId",
  requireAuth,
  validate({ params: destV.destinationIdParam }),
  saved.unsave,
);

module.exports = router;