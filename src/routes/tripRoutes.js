'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const tripV = require("../validators/tripValidators");
const trips = require("../controllers/tripController");

const router = Router();

router.get(
  "/trips",
  requireAuth,
  validate({ query: tripV.listQuery }),
  trips.list,
);

router.post(
  "/trips",
  requireAuth,
  validate({ body: tripV.createTrip }),
  trips.create,
);

router.get(
  "/trips/:tripId",
  requireAuth,
  validate({ params: tripV.tripIdParam }),
  trips.get,
);

router.put(
  "/trips/:tripId",
  requireAuth,
  validate({ params: tripV.tripIdParam, body: tripV.updateTrip }),
  trips.update,
);

router.patch(
  "/trips/:tripId",
  requireAuth,
  validate({ params: tripV.tripIdParam, body: tripV.updateTrip }),
  trips.update,
);

router.patch(
  "/trips/:tripId/budget",
  requireAuth,
  validate({ params: tripV.tripIdParam, body: tripV.updateBudget }),
  trips.updateBudget,
);

router.delete(
  "/trips/:tripId",
  requireAuth,
  validate({ params: tripV.tripIdParam }),
  trips.remove,
);

router.put(
  "/trips/:tripId/destinations",
  requireAuth,
  validate({ params: tripV.tripIdParam, body: tripV.setDestinations }),
  trips.setDestinations,
);
router.post(
  "/trips/:tripId/destinations",
  requireAuth,
  validate({ params: tripV.tripIdParam, body: tripV.addDestination }),
  trips.addDestination,
);
router.delete(
  "/trips/:tripId/destinations/:destinationId",
  requireAuth,
  validate({ params: tripV.tripDestinationParams }),
  trips.removeDestination,
);

module.exports = router;