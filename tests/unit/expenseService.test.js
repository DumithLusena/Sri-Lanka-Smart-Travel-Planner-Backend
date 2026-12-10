'use strict';

jest.mock('../../src/config/database', () => ({
  query: jest.fn(),
  withTransaction: jest.fn((work) => work('fake-conn')),
}));
jest.mock('../../src/services/tripService', () => ({ requireActiveTrip: jest.fn() }));
jest.mock('../../src/repositories/expenseRepository', () => ({
  toExpense: jest.requireActual('../../src/repositories/expenseRepository').toExpense,
  findRaw: jest.fn(),
  listByTrip: jest.fn(),
  totalsByCategory: jest.fn(),
  totalsByDate: jest.fn(),
  insert: jest.fn(),
  update: jest.fn(),
  softDelete: jest.fn(),
}));

const database = require('../../src/config/database');
const repo = require('../../src/repositories/expenseRepository');
const tripService = require('../../src/services/tripService');
const ApiError = require('../../src/utils/ApiError');
const expenseService = require('../../src/services/expenseService');

const USER_ID = 1;
const OTHER_USER_ID = 2;
const TRIP_ID = '11111111-1111-4111-8111-111111111111';
const EXPENSE_ID = '22222222-2222-4222-8222-222222222222';
const CONN = 'fake-conn';

const newExpense = {
  category: 'food',
  title: 'Kottu in Kandy',
  amount: 1500,
  expenseDate: '2026-01-02',
};

const rawExpense = (overrides = {}) => ({
  id: EXPENSE_ID,
  trip_id: TRIP_ID,
  user_id: USER_ID,
  category: 'food',
  title: 'Kottu in Kandy',
  amount: '1500.00',
  expense_date: '2026-01-02',
  notes: null,
  version: 3,
  created_at: '2026-01-02 08:00:00.000',
  updated_at: '2026-01-02 08:00:00.000',
  deleted_at: null,
  trip_deleted_at: null,
  ...overrides,
});

beforeEach(() => {
  jest.resetAllMocks();
  database.withTransaction.mockImplementation((work) => work(CONN));
  tripService.requireActiveTrip.mockResolvedValue({});
});

describe('buildSummary', () => {
  const trip = { budget: 10000, currency: 'LKR', startDate: '2026-01-01', endDate: '2026-01-10' };
  const build = (overrides = {}, categories = [], dates = [], today = '2026-01-04') =>
    expenseService.buildSummary({ ...trip, ...overrides }, categories, dates, today);

  test('calculates spending totals and daily averages', () => {
    const result = build({}, [
      { category: 'food', total: '3000.00', count: 2 },
      { category: 'transport', total: '1000.00', count: 1 },
    ]);

    expect(result).toMatchObject({
      currency: 'LKR',
      budget: 10000,
      totalSpent: 4000,
      remaining: 6000,
      percentUsed: 40,
      isOverBudget: false,
      tripDays: 10,
      elapsedDays: 4,
      dailyBudget: 1000,
      averageDailySpend: 1000,
    });
  });

  test('lists every category, with zeros for unused ones', () => {
    const { byCategory } = build({}, [
      { category: 'food', total: 3000, count: 2 },
      { category: 'transport', total: 1000, count: 1 },
    ]);

    expect(byCategory).toEqual([
      { category: 'accommodation', total: 0, count: 0, percentOfSpend: 0 },
      { category: 'food', total: 3000, count: 2, percentOfSpend: 75 },
      { category: 'transport', total: 1000, count: 1, percentOfSpend: 25 },
      { category: 'activities', total: 0, count: 0, percentOfSpend: 0 },
      { category: 'other', total: 0, count: 0, percentOfSpend: 0 },
    ]);
  });

  test('converts the date totals', () => {
    const { byDate } = build({}, [], [{ expense_date: '2026-01-02', total: '1500.50' }]);
    expect(byDate).toEqual([{ date: '2026-01-02', total: 1500.5 }]);
  });

  test.each([
    ['exactly on budget', 10000, 0, false],
    ['over budget', 10000.01, -0.01, true],
  ])('budget check: %s', (_name, total, remaining, isOverBudget) => {
    expect(build({}, [{ category: 'food', total, count: 1 }])).toMatchObject({ remaining, isOverBudget });
  });

  test('a zero budget is treated as "no budget"', () => {
    expect(build({ budget: 0 }, [{ category: 'food', total: 500, count: 1 }])).toMatchObject({
      percentUsed: null,
      dailyBudget: null,
      isOverBudget: false,
    });
  });

  test.each([
    ['before the trip', '2025-12-31', 0, null],
    ['on the first day', '2026-01-01', 1, 1000],
    ['on the last day', '2026-01-10', 10, 100],
    ['after the trip', '2026-02-01', 10, 100],
  ])('elapsed days %s', (_name, today, elapsedDays, averageDailySpend) => {
    const result = build({}, [{ category: 'food', total: 1000, count: 1 }], [], today);
    expect(result).toMatchObject({ elapsedDays, averageDailySpend });
  });

  test('rounds money to two decimals', () => {
    const result = build({}, [
      { category: 'food', total: 0.1, count: 1 },
      { category: 'other', total: 0.2, count: 1 },
    ]);
    expect(result.totalSpent).toBe(0.3);
  });
});

describe('create', () => {
  test('saves a new expense with a generated id', async () => {
    repo.findRaw.mockResolvedValueOnce(null).mockResolvedValueOnce(rawExpense());

    const result = await expenseService.create(USER_ID, TRIP_ID, newExpense);

    expect(tripService.requireActiveTrip).toHaveBeenCalledWith(USER_ID, TRIP_ID, CONN);
    expect(repo.insert).toHaveBeenCalledWith(CONN, TRIP_ID, {
      ...newExpense,
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    expect(result).toMatchObject({ created: true, expense: { tripId: TRIP_ID, amount: 1500 } });
  });

  test('returns the existing expense when the same id is sent again', async () => {
    repo.findRaw.mockResolvedValue(rawExpense());

    const result = await expenseService.create(USER_ID, TRIP_ID, { ...newExpense, id: EXPENSE_ID });

    expect(result).toMatchObject({ created: false, expense: { id: EXPENSE_ID } });
    expect(repo.insert).not.toHaveBeenCalled();
  });

  test.each([
    ['another user', { user_id: OTHER_USER_ID }],
    ['another trip', { trip_id: 'different-trip' }],
  ])('rejects an id already used by %s', async (_name, overrides) => {
    repo.findRaw.mockResolvedValue(rawExpense(overrides));

    await expect(
      expenseService.create(USER_ID, TRIP_ID, { ...newExpense, id: EXPENSE_ID }),
    ).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });
    expect(repo.insert).not.toHaveBeenCalled();
  });

  test('does not save when the trip is unavailable', async () => {
    tripService.requireActiveTrip.mockRejectedValue(ApiError.notFound('Trip'));

    await expect(expenseService.create(USER_ID, TRIP_ID, newExpense)).rejects.toMatchObject({ status: 404 });
    expect(repo.insert).not.toHaveBeenCalled();
  });
});

describe('get', () => {
  test('returns the expense to its owner', async () => {
    repo.findRaw.mockResolvedValue(rawExpense());
    await expect(expenseService.get(USER_ID, EXPENSE_ID)).resolves.toMatchObject({ id: EXPENSE_ID, amount: 1500 });
  });

  test.each([
    ['does not exist', null, 404],
    ['belongs to another user', rawExpense({ user_id: OTHER_USER_ID }), 404],
    ['was deleted', rawExpense({ deleted_at: '2026-01-03 00:00:00.000' }), 410],
    ['is in a deleted trip', rawExpense({ trip_deleted_at: '2026-01-03 00:00:00.000' }), 410],
  ])('fails when the expense %s', async (_name, raw, status) => {
    repo.findRaw.mockResolvedValue(raw);
    await expect(expenseService.get(USER_ID, EXPENSE_ID)).rejects.toMatchObject({ status });
  });
});

describe('update', () => {
  test('updates when the version matches', async () => {
    const data = { amount: 2000, version: 3 };
    repo.findRaw
      .mockResolvedValueOnce(rawExpense())
      .mockResolvedValueOnce(rawExpense({ amount: '2000.00', version: 4 }));

    const result = await expenseService.update(USER_ID, EXPENSE_ID, data);

    expect(repo.update).toHaveBeenCalledWith(CONN, EXPENSE_ID, data);
    expect(result).toMatchObject({ amount: 2000, version: 4 });
  });

  test('rejects a stale version and returns the current expense', async () => {
    repo.findRaw.mockResolvedValue(rawExpense());

    await expect(
      expenseService.update(USER_ID, EXPENSE_ID, { amount: 2000, version: 2 }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'VERSION_CONFLICT',
      details: { current: { id: EXPENSE_ID, version: 3 } },
    });
    expect(repo.update).not.toHaveBeenCalled();
  });

  test("cannot update another user's expense", async () => {
    repo.findRaw.mockResolvedValue(rawExpense({ user_id: OTHER_USER_ID }));

    await expect(expenseService.update(USER_ID, EXPENSE_ID, { amount: 1 })).rejects.toMatchObject({ status: 404 });
    expect(repo.update).not.toHaveBeenCalled();
  });
});

describe('remove', () => {
  test('soft deletes the expense', async () => {
    repo.findRaw.mockResolvedValue(rawExpense());

    await expect(expenseService.remove(USER_ID, EXPENSE_ID)).resolves.toEqual({ alreadyDeleted: false });
    expect(repo.softDelete).toHaveBeenCalledWith(CONN, EXPENSE_ID);
  });

  test('does nothing when it is already deleted', async () => {
    repo.findRaw.mockResolvedValue(rawExpense({ deleted_at: '2026-01-03 00:00:00.000' }));

    await expect(expenseService.remove(USER_ID, EXPENSE_ID)).resolves.toEqual({ alreadyDeleted: true });
    expect(repo.softDelete).not.toHaveBeenCalled();
  });

  test("cannot delete another user's expense", async () => {
    repo.findRaw.mockResolvedValue(rawExpense({ user_id: OTHER_USER_ID }));

    await expect(expenseService.remove(USER_ID, EXPENSE_ID)).rejects.toMatchObject({ status: 404 });
    expect(repo.softDelete).not.toHaveBeenCalled();
  });
});
