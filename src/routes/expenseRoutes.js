'use strict';

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const expV = require("../validators/expenseValidators");
const tripV = require("../validators/tripValidators");
const expenses = require("../controllers/expenseController");

const router = Router();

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

module.exports = router;