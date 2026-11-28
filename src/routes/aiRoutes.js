'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { aiLimiter } = require("../middleware/rateLimiters");

const aiV = require("../validators/aiValidators");
const { ai } = require("../controllers/miscControllers");

const router = Router();

router.get("/ai/status", requireAuth, ai.status);

router.post(
  "/ai/itinerary",
  requireAuth,
  aiLimiter,
  validate({ body: aiV.generateItinerary }),
  ai.generate,
);

module.exports = router;