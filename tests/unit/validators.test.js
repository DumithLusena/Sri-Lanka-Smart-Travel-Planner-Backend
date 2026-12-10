'use strict';

const trip = require('../../src/validators/tripValidators');
const expense = require('../../src/validators/expenseValidators');
const itinerary = require('../../src/validators/itineraryValidators');
const ai = require('../../src/validators/aiValidators');

const fieldsWithErrors = (schema, data) => {
  const result = schema.safeParse(data);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
};

describe('createTrip', () => {
  const valid = { title: 'Ella trip', startDate: '2026-01-01', endDate: '2026-01-05' };

  test('fills in defaults', () => {
    expect(trip.createTrip.parse(valid)).toEqual({
      ...valid, travellers: 1, budget: 0, currency: 'LKR', destinationIds: [],
    });
  });

  test('cleans up input', () => {
    const parsed = trip.createTrip.parse({
      ...valid, title: '  Ella trip ', currency: 'usd', budget: '99.999', destinationIds: [1, 1, 2],
    });
    expect(parsed).toMatchObject({ title: 'Ella trip', currency: 'USD', budget: 100, destinationIds: [1, 2] });
  });

  test.each([
    ['short title', { title: 'A' }, 'title'],
    ['impossible date', { startDate: '2026-02-30' }, 'startDate'],
    ['end before start', { endDate: '2025-12-31' }, 'endDate'],
    ['61 days', { endDate: '2026-03-02' }, 'endDate'],
    ['negative budget', { budget: -1 }, 'budget'],
    ['zero travellers', { travellers: 0 }, 'travellers'],
    ['bad currency', { currency: 'RUPEES' }, 'currency'],
  ])('rejects %s', (_name, overrides, field) => {
    expect(fieldsWithErrors(trip.createTrip, { ...valid, ...overrides })).toContain(field);
  });

  test('allows exactly 60 days', () => {
    expect(fieldsWithErrors(trip.createTrip, { ...valid, endDate: '2026-03-01' })).toEqual([]);
  });
});

test('updateTrip needs a field other than version', () => {
  expect(trip.updateTrip.safeParse({ version: 2 }).success).toBe(false);
  expect(trip.updateTrip.parse({ title: 'New name' })).toEqual({ title: 'New name' });
});

describe('createExpense', () => {
  const valid = { category: 'food', title: 'Lunch', amount: 500, expenseDate: '2026-01-02' };

  test('accepts a valid expense', () => {
    expect(fieldsWithErrors(expense.createExpense, valid)).toEqual([]);
  });

  test.each([
    ['zero amount', { amount: 0 }, 'amount'],
    ['amount that rounds to zero', { amount: 0.001 }, 'amount'],
    ['text amount', { amount: 'abc' }, 'amount'],
    ['unknown category', { category: 'gifts' }, 'category'],
    ['empty title', { title: '   ' }, 'title'],
    ['bad date', { expenseDate: '02/01/2026' }, 'expenseDate'],
  ])('rejects %s', (_name, overrides, field) => {
    expect(fieldsWithErrors(expense.createExpense, { ...valid, ...overrides })).toContain(field);
  });
});

describe('createActivity', () => {
  const valid = { dayNumber: 1, title: 'Hike' };

  test('fills in defaults', () => {
    expect(itinerary.createActivity.parse(valid)).toEqual({
      ...valid, estimatedCost: 0, activityType: 'activity', isCompleted: false,
    });
  });

  test.each([
    ['day 0', { dayNumber: 0 }, 'dayNumber'],
    ['invalid time', { startTime: '25:00' }, 'startTime'],
    ['end before start', { startTime: '10:00', endTime: '09:00' }, 'endTime'],
    ['unknown type', { activityType: 'flying' }, 'activityType'],
  ])('rejects %s', (_name, overrides, field) => {
    expect(fieldsWithErrors(itinerary.createActivity, { ...valid, ...overrides })).toContain(field);
  });
});

describe('generateItinerary', () => {
  const valid = {
    startLocation: 'Colombo',
    startDate: '2026-01-01',
    endDate: '2026-01-14',
    travellers: 2,
    budget: 50000,
    interests: ['tea'],
    travelStyle: 'comfort',
  };

  test('accepts 14 days', () => {
    expect(fieldsWithErrors(ai.generateItinerary, valid)).toEqual([]);
  });

  test.each([
    ['15 days', { endDate: '2026-01-15' }, 'endDate'],
    ['no interests', { interests: [] }, 'interests'],
    ['unknown style', { travelStyle: 'wild' }, 'travelStyle'],
  ])('rejects %s', (_name, overrides, field) => {
    expect(fieldsWithErrors(ai.generateItinerary, { ...valid, ...overrides })).toContain(field);
  });
});
