'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const itinV = require("../validators/itineraryValidators");
const tripV = require("../validators/tripValidators");
const itineraries = require("../controllers/itineraryController");

const router = Router();

router.get(
  "/trips/:tripId/itinerary",
  requireAuth,
  validate({ params: tripV.tripIdParam }),
  itineraries.getForTrip,
);

router.post(
  "/trips/:tripId/itinerary",
  requireAuth,
  validate({ params: tripV.tripIdParam, body: itinV.saveItinerary }),
  itineraries.saveToTrip,
);

router.get(
  "/itineraries/:itineraryId",
  requireAuth,
  validate({ params: itinV.itineraryIdParam }),
  itineraries.get,
);

router.patch(
  "/itineraries/:itineraryId",
  requireAuth,
  validate({ params: itinV.itineraryIdParam, body: itinV.updateItinerary }),
  itineraries.update,
);

router.delete(
  "/itineraries/:itineraryId",
  requireAuth,
  validate({ params: itinV.itineraryIdParam }),
  itineraries.remove,
);

router.post(
  "/itineraries/:itineraryId/activities",
  requireAuth,
  validate({ params: itinV.itineraryIdParam, body: itinV.createActivity }),
  itineraries.addActivity,
);

router.patch(
  "/itineraries/:itineraryId/activities/reorder",
  requireAuth,
  validate({ params: itinV.itineraryIdParam, body: itinV.reorderActivities }),
  itineraries.reorder,
);

router.put(
  "/activities/:activityId",
  requireAuth,
  validate({ params: itinV.activityIdParam, body: itinV.updateActivity }),
  itineraries.updateActivity,
);

router.patch(
  "/activities/:activityId",
  requireAuth,
  validate({ params: itinV.activityIdParam, body: itinV.updateActivity }),
  itineraries.updateActivity,
);

router.delete(
  "/activities/:activityId",
  requireAuth,
  validate({ params: itinV.activityIdParam }),
  itineraries.removeActivity,
);

module.exports = router;