'use strict';

const { Router } = require('express');
const { optionalAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const destV = require("../validators/destinationValidators");
const destinations = require("../controllers/destinationController");

const router = Router();

router.get("/categories", destinations.categories);
router.get(
  "/destinations",
  optionalAuth,
  validate({ query: destV.listQuery }),
  destinations.list,
);
router.get("/destinations/featured", optionalAuth, destinations.featured);

router.get("/destinations/popular", optionalAuth, destinations.popular);

router.get(
  "/destinations/:idOrSlug",
  optionalAuth,
  validate({ params: destV.idOrSlugParam }),
  destinations.get,
);

module.exports = router;