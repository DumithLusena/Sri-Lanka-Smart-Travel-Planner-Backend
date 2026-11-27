'use strict';

const crypto = require('crypto');
const { withTransaction } = require('../config/database');
const ApiError = require('../utils/ApiError');
const repo = require('../repositories/expenseRepository');
const tripService = require('./tripService');
const { assertOwned, assertActive, assertVersion } = require('./ownership');
const { EXPENSE_CATEGORIES } = require('../validators/expenseValidators');
const { daysBetweenInclusive, todayIso } = require('../utils/dates');

const round2 = (n) => Math.round(n * 100) / 100;

async function list(userId, tripId) {
  await tripService.requireActiveTrip(userId, tripId);
  return (await repo.listByTrip(tripId)).map(repo.toExpense);
}

function buildSummary({ budget, currency, startDate, endDate }, categoryRows, dateRows, today = todayIso()) {
  const totals = new Map(categoryRows.map((r) => [r.category, { total: Number(r.total), count: Number(r.count) }]));
  const totalSpent = round2([...totals.values()].reduce((s, t) => s + t.total, 0));
  const tripDays = daysBetweenInclusive(startDate, endDate);
  let elapsedDays;
  if (today < startDate) elapsedDays = 0;
  else if (today > endDate) elapsedDays = tripDays;
  else elapsedDays = daysBetweenInclusive(startDate, today);

  return {
    currency,
    budget: round2(budget),
    totalSpent,
    remaining: round2(budget - totalSpent),
    percentUsed: budget > 0 ? round2((totalSpent / budget) * 100) : null,
    isOverBudget: budget > 0 && totalSpent > budget,
    tripDays,
    elapsedDays,
    dailyBudget: budget > 0 ? round2(budget / tripDays) : null,
    averageDailySpend: elapsedDays > 0 ? round2(totalSpent / elapsedDays) : null,
    byCategory: EXPENSE_CATEGORIES.map((category) => {
      const t = totals.get(category) || { total: 0, count: 0 };
      return {
        category,
        total: round2(t.total),
        count: t.count,
        percentOfSpend: totalSpent > 0 ? round2((t.total / totalSpent) * 100) : 0,
      };
    }),
    byDate: dateRows.map((r) => ({ date: r.expense_date, total: round2(Number(r.total)) })),
  };
}

async function summary(userId, tripId) {
  const trip = await tripService.requireActiveTrip(userId, tripId);
  const [categoryRows, dateRows] = await Promise.all([repo.totalsByCategory(tripId), repo.totalsByDate(tripId)]);
  return buildSummary(
    { budget: Number(trip.budget), currency: trip.currency, startDate: trip.start_date, endDate: trip.end_date },
    categoryRows,
    dateRows,
  );
}

async function create(userId, tripId, data) {
  const id = data.id || crypto.randomUUID();
  return withTransaction(async (conn) => {
    await tripService.requireActiveTrip(userId, tripId, conn);
    const existing = await repo.findRaw(id, conn);
    if (existing) {
      if (Number(existing.user_id) !== Number(userId) || existing.trip_id !== tripId) {
        throw ApiError.conflict('Expense id already in use');
      }
      return { expense: repo.toExpense(existing), created: false };
    }
    await repo.insert(conn, tripId, { ...data, id });
    return { expense: repo.toExpense(await repo.findRaw(id, conn)), created: true };
  });
}

async function load(userId, id, conn) {
  return assertOwned(await repo.findRaw(id, conn), userId, 'Expense');
}

async function get(userId, id) {
  const raw = await load(userId, id);
  assertActive(raw, 'Expense', [raw.trip_deleted_at]);
  return repo.toExpense(raw);
}

async function update(userId, id, data, { expectedVersion } = {}) {
  return withTransaction(async (conn) => {
    const raw = await load(userId, id, conn);
    assertActive(raw, 'Expense', [raw.trip_deleted_at]);
    assertVersion(raw, expectedVersion ?? data.version, repo.toExpense);
    await repo.update(conn, id, data);
    return repo.toExpense(await repo.findRaw(id, conn));
  });
}

async function remove(userId, id, { expectedVersion } = {}) {
  return withTransaction(async (conn) => {
    const raw = await load(userId, id, conn);
    if (raw.deleted_at) return { alreadyDeleted: true };
    assertVersion(raw, expectedVersion, repo.toExpense);
    await repo.softDelete(conn, id);
    return { alreadyDeleted: false };
  });
}

module.exports = { list, summary, buildSummary, create, get, update, remove };
