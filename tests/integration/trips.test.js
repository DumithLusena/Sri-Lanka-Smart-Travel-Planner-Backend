'use strict';

jest.mock('../../src/config/database', () => require('../helpers/mocks').mockDatabase());
jest.mock('../../src/repositories/tripRepository', () => require('../helpers/mocks').mockRepository('tripRepository'));
jest.mock('../../src/repositories/destinationRepository', () => require('../helpers/mocks').mockRepository('destinationRepository'));
jest.mock('../../src/repositories/itineraryRepository', () => require('../helpers/mocks').mockRepository('itineraryRepository'));

const tripRepo = require('../../src/repositories/tripRepository');
const destinationRepo = require('../../src/repositories/destinationRepository');
const { apiClient, tripRow, CONN, TRIP_ID, USER_ID, OTHER_USER_ID } = require('../helpers/fixtures');

const api = apiClient();
const newTrip = { title: 'Hill country', startDate: '2026-01-01', endDate: '2026-01-10' };
const tripPath = `/trips/${TRIP_ID}`;
const DELETED = '2026-01-03 00:00:00.000';

beforeEach(() => {
  jest.resetAllMocks();
  tripRepo.findRaw.mockResolvedValue(tripRow());
  tripRepo.destinationIdsFor.mockResolvedValue(new Map([[TRIP_ID, [1]]]));
  destinationRepo.existingIds.mockImplementation(async (ids) => new Set(ids.filter((id) => id < 100)));
  destinationRepo.findByIds.mockResolvedValue([]);
});

describe('GET /trips', () => {
  beforeEach(() => {
    tripRepo.listByUser.mockResolvedValue([
      tripRow({ start_date: '2000-01-01', end_date: '2000-01-02' }),
      tripRow({ start_date: '2999-01-01', end_date: '2999-01-02' }),
    ]);
  });

  test("lists only the logged-in user's trips", async () => {
    const res = await api.get('/trips');
    expect(tripRepo.listByUser).toHaveBeenCalledWith(USER_ID);
    expect(res.body.data.map((t) => t.status)).toEqual(['completed', 'upcoming']);
  });

  test('filters by status', async () => {
    const res = await api.get('/trips?status=upcoming');
    expect(res.body.data.map((t) => t.startDate)).toEqual(['2999-01-01']);
  });

  test('rejects an unknown status', async () => {
    expect((await api.get('/trips?status=lost')).status).toBe(422);
  });
});

describe('GET /trips/:id', () => {
  test('returns the trip with its remaining budget', async () => {
    const res = await api.get(tripPath);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      durationDays: 10, budget: 10000, totalSpent: 2500.5, remainingBudget: 7499.5, itinerary: null,
    });
  });

  test.each([
    ['missing', null, 404],
    ["another user's", tripRow({ user_id: OTHER_USER_ID }), 404],
    ['deleted', tripRow({ deleted_at: DELETED }), 410],
  ])('%s trip', async (_name, row, status) => {
    tripRepo.findRaw.mockResolvedValue(row);
    expect((await api.get(tripPath)).status).toBe(status);
  });

  test('rejects an invalid id', async () => {
    expect((await api.get('/trips/abc')).status).toBe(422);
  });
});

describe('POST /trips', () => {
  test('creates a trip with its destinations', async () => {
    tripRepo.findRaw.mockResolvedValueOnce(null);
    const res = await api.post('/trips').send({ ...newTrip, destinationIds: [1, 2] });

    expect(res.status).toBe(201);
    expect(tripRepo.insert).toHaveBeenCalledWith(
      CONN, USER_ID, expect.objectContaining({ title: 'Hill country', currency: 'LKR' }),
    );
    expect(tripRepo.replaceDestinations).toHaveBeenCalledWith(CONN, expect.any(String), [1, 2]);
  });

  test('sending the same trip twice does not duplicate it', async () => {
    expect((await api.post('/trips').send({ ...newTrip, id: TRIP_ID })).status).toBe(200);
    expect(tripRepo.insert).not.toHaveBeenCalled();
  });

  test("cannot reuse another user's trip id", async () => {
    tripRepo.findRaw.mockResolvedValue(tripRow({ user_id: OTHER_USER_ID }));
    expect((await api.post('/trips').send({ ...newTrip, id: TRIP_ID })).status).toBe(409);
  });

  test('rejects an unknown destination', async () => {
    tripRepo.findRaw.mockResolvedValueOnce(null);
    expect((await api.post('/trips').send({ ...newTrip, destinationIds: [999] })).status).toBe(422);
    expect(tripRepo.insert).not.toHaveBeenCalled();
  });
});

describe('PATCH /trips/:id', () => {
  test('updates the trip', async () => {
    expect((await api.patch(tripPath).send({ title: 'Renamed', version: 3 })).status).toBe(200);
    expect(tripRepo.update).toHaveBeenCalledWith(CONN, TRIP_ID, { title: 'Renamed', version: 3 });
  });

  test.each([
    ['stale version', { title: 'Renamed', version: 2 }, 409],
    ['end date before the saved start date', { endDate: '2025-12-31' }, 422],
    ['start date that makes the saved trip too long', { startDate: '2025-10-01' }, 422],
    ['empty update', {}, 422],
  ])('rejects %s', async (_name, body, status) => {
    expect((await api.patch(tripPath).send(body)).status).toBe(status);
    expect(tripRepo.update).not.toHaveBeenCalled();
  });

  test("cannot update another user's trip", async () => {
    tripRepo.findRaw.mockResolvedValue(tripRow({ user_id: OTHER_USER_ID }));
    expect((await api.patch(tripPath).send({ title: 'Hacked' })).status).toBe(404);
    expect(tripRepo.update).not.toHaveBeenCalled();
  });

  test('updates the budget', async () => {
    expect((await api.patch(`${tripPath}/budget`).send({ budget: 5000 })).status).toBe(200);
    expect(tripRepo.update).toHaveBeenCalledWith(CONN, TRIP_ID, { budget: 5000 });
  });
});

describe('DELETE /trips/:id', () => {
  test('deletes the trip and everything in it', async () => {
    expect((await api.delete(tripPath)).status).toBe(204);
    expect(tripRepo.softDeleteCascade).toHaveBeenCalledWith(CONN, TRIP_ID);
  });

  test.each([
    ['another user owns it', { user_id: OTHER_USER_ID }, '', 404],
    ['the version is stale', {}, '?version=2', 409],
    ['it is already deleted', { deleted_at: DELETED }, '', 204],
  ])('does not delete when %s', async (_name, row, queryString, status) => {
    tripRepo.findRaw.mockResolvedValue(tripRow(row));
    expect((await api.delete(tripPath + queryString)).status).toBe(status);
    expect(tripRepo.softDeleteCascade).not.toHaveBeenCalled();
  });
});

describe('trip destinations', () => {
  test.each([
    [true, 1],
    [false, 0],
  ])('adding (new: %s) bumps the version %i times', async (added, times) => {
    tripRepo.addDestination.mockResolvedValue(added);
    expect((await api.post(`${tripPath}/destinations`).send({ destinationId: 1 })).status).toBe(200);
    expect(tripRepo.bumpVersion).toHaveBeenCalledTimes(times);
  });

  test('replaces destinations', async () => {
    expect((await api.put(`${tripPath}/destinations`).send({ destinationIds: [2, 1] })).status).toBe(200);
    expect(tripRepo.replaceDestinations).toHaveBeenCalledWith(CONN, TRIP_ID, [2, 1]);
  });

  test('removes a destination', async () => {
    tripRepo.removeDestination.mockResolvedValue(true);
    expect((await api.delete(`${tripPath}/destinations/1`)).status).toBe(200);
    expect(tripRepo.removeDestination).toHaveBeenCalledWith(CONN, TRIP_ID, 1);
  });
});
