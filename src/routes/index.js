'use strict';

const { Router } = require("express");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { authLimiter, aiLimiter } = require("../middleware/rateLimiters");
const db = require("../config/database");

const authV = require("../validators/authValidators");
const destV = require("../validators/destinationValidators");
const tripV = require("../validators/tripValidators");
const itinV = require("../validators/itineraryValidators");
const expV = require("../validators/expenseValidators");
const aiV = require("../validators/aiValidators");

const auth = require("../controllers/authController");
const users = require("../controllers/userController");
const destinations = require("../controllers/destinationController");
const trips = require("../controllers/tripController");
const itineraries = require("../controllers/itineraryController");
const expenses = require("../controllers/expenseController");
const { ai } = require("../controllers/miscControllers");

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

// Destination & Category routes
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

// Trip routes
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

// Itinerary routes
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

// Itinerary activities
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

// Expense routes
router.get(
  "/trips/:tripId/expenses",
  requireAuth,
  validate({ params: tripV.tripIdParam }),
  expenses.list,
);

router.get(
  "/trips/:tripId/expenses/summary",
  requireAuth,
  validate({ params: tripV.tripIdParam }),
  expenses.summary,
);

router.post(
  "/trips/:tripId/expenses",
  requireAuth,
  validate({ params: tripV.tripIdParam, body: expV.createExpense }),
  expenses.create,
);

router.get(
  "/expenses/:expenseId",
  requireAuth,
  validate({ params: expV.expenseIdParam }),
  expenses.get,
);

router.put(
  "/expenses/:expenseId",
  requireAuth,
  validate({ params: expV.expenseIdParam, body: expV.updateExpense }),
  expenses.update,
);

router.patch(
  "/expenses/:expenseId",
  requireAuth,
  validate({ params: expV.expenseIdParam, body: expV.updateExpense }),
  expenses.update,
);

router.delete(
  "/expenses/:expenseId",
  requireAuth,
  validate({ params: expV.expenseIdParam }),
  expenses.remove,
);

// AI trip planning route
router.get("/ai/status", requireAuth, ai.status);

router.post(
  "/ai/itinerary",
  requireAuth,
  aiLimiter,
  validate({ body: aiV.generateItinerary }),
  ai.generate,
);

module.exports = router;