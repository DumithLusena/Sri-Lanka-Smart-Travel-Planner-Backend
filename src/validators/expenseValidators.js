'use strict';

const {
  z, uuid, isoDate, money, trimmed, optionalText,
} = require('./common');

const EXPENSE_CATEGORIES = ['accommodation', 'food', 'transport', 'activities', 'other'];

const positiveMoney = money.refine((v) => v > 0, 'Amount must be greater than zero');

const createExpense = z.object({
  id: uuid.optional(),
  category: z.enum(EXPENSE_CATEGORIES, { message: `Category must be one of: ${EXPENSE_CATEGORIES.join(', ')}` }),
  title: trimmed(1, 120, 'Title'),
  amount: positiveMoney,
  expenseDate: isoDate,
  notes: optionalText(500),
});

const updateExpense = z
  .object({
    category: createExpense.shape.category.optional(),
    title: createExpense.shape.title.optional(),
    amount: positiveMoney.optional(),
    expenseDate: isoDate.optional(),
    notes: optionalText(500),
    version: z.coerce.number().int().positive().optional(),
  })
  .refine((v) => Object.keys(v).some((k) => k !== 'version'), 'Provide at least one field to update');

const expenseIdParam = z.object({ expenseId: uuid });

module.exports = { EXPENSE_CATEGORIES, createExpense, updateExpense, expenseIdParam };
