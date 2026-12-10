'use strict';

jest.mock('../../src/config/database', () => require('../helpers/mocks').mockDatabase());
jest.mock('../../src/repositories/tripRepository', () => require('../helpers/mocks').mockRepository('tripRepository'));
jest.mock('../../src/repositories/destinationRepository', () => require('../helpers/mocks').mockRepository('destinationRepository'));
jest.mock('../../src/repositories/itineraryRepository', () => require('../helpers/mocks').mockRepository('itineraryRepository'));

const tripRepo = require('../../src/repositories/tripRepository');
const destinationRepo = require('../../src/repositories/destinationRepository');
const repo = require('../../src/repositories/itineraryRepository');
const {
  apiClient, tripRow, itineraryRow, activityRow, CONN, TRIP_ID, ITINERARY_ID, ACTIVITY_ID, OTHER_USER_ID,
} = require('../helpers/fixtures');

const api = apiClient();
const tripItinerary = `/trips/${TRIP_ID}/itinerary`;
const itineraryPath = `/itineraries/${ITINERARY_ID}`;
const activityPath = `/activities/${ACTIVITY_ID}`;
const DELETED = '2026-01-03 00:00:00.000';

beforeEach(() => {
  jest.resetAllMocks();
  tripRepo.findRaw.mockResolvedValue(tripRow());
  destinationRepo.existingIds.mockResolvedValue(new Set([1]));
  repo.findRaw.mockResolvedValue(itineraryRow());
  repo.findActivityRaw.mockResolvedValue(activityRow());
  repo.listActivities.mockResolvedValue([
    activityRow({ id: 'b', day_number: 2, estimated_cost: '300.50' }),
    activityRow({ id: 'a', day_number: 1, estimated_cost: '500.00' }),
    activityRow({ id: 'c', day_number: 2, estimated_cost: '200.00' }),
  ]);
});

describe('reading', () => {
  test('groups activities by day and adds up the cost', async () => {
    const { body } = await api.get(itineraryPath);
    expect(body.data.totalEstimatedCost).toBe(1000.5);
    expect(body.data.days.map((d) => [d.dayNumber, d.estimatedCost, d.activities.map((a) => a.id)])).toEqual([
      [1, 500, ['a']],
      [2, 500.5, ['b', 'c']],
    ]);
  });

  test.each([
    ["another user's", { user_id: OTHER_USER_ID }, 404],
    ['deleted', { deleted_at: DELETED }, 410],
    ['in a deleted trip', { trip_deleted_at: DELETED }, 410],
  ])('itinerary that is %s', async (_name, row, status) => {
    repo.findRaw.mockResolvedValue(itineraryRow(row));
    expect((await api.get(itineraryPath)).status).toBe(status);
  });

  test('trip without an itinerary', async () => {
    repo.findActiveByTrip.mockResolvedValue(null);
    expect((await api.get(tripItinerary)).status).toBe(404);
  });
});

describe('saving to a trip', () => {
  const body = {
    title: 'New plan',
    activities: [
      { dayNumber: 1, title: 'A' },
      { dayNumber: 2, title: 'B' },
      { dayNumber: 1, title: 'C' },
    ],
  };

  test('replaces the old itinerary and numbers activities per day', async () => {
    repo.findRaw.mockResolvedValueOnce(null);
    repo.findActiveByTrip.mockResolvedValue(itineraryRow({ id: 'old' }));

    expect((await api.post(tripItinerary).send(body)).status).toBe(201);
    expect(repo.softDelete).toHaveBeenCalledWith(CONN, 'old');
    expect(repo.insertActivity.mock.calls.map(([, , a]) => [a.title, a.position])).toEqual([
      ['A', 0],
      ['B', 0],
      ['C', 1],
    ]);
  });

  test('an unknown destination leaves the old itinerary alone', async () => {
    repo.findRaw.mockResolvedValueOnce(null);
    const activities = [{ dayNumber: 1, title: 'A', destinationId: 999 }];

    expect((await api.post(tripItinerary).send({ ...body, activities })).status).toBe(422);
    expect(repo.softDelete).not.toHaveBeenCalled();
  });

  test("cannot save to another user's trip", async () => {
    tripRepo.findRaw.mockResolvedValue(tripRow({ user_id: OTHER_USER_ID }));
    expect((await api.post(tripItinerary).send(body)).status).toBe(404);
    expect(repo.insert).not.toHaveBeenCalled();
  });
});

describe('changing an itinerary', () => {
  test('updates', async () => {
    expect((await api.patch(itineraryPath).send({ title: 'Renamed' })).status).toBe(200);
    expect(repo.update).toHaveBeenCalledWith(CONN, ITINERARY_ID, { title: 'Renamed' });
  });

  test('deletes', async () => {
    expect((await api.delete(itineraryPath)).status).toBe(204);
    expect(repo.softDelete).toHaveBeenCalledWith(CONN, ITINERARY_ID);
  });

  test('rejects stale versions', async () => {
    expect((await api.patch(itineraryPath).send({ title: 'Renamed', version: 2 })).status).toBe(409);
    expect((await api.delete(`${itineraryPath}?version=2`)).status).toBe(409);
    expect(repo.update).not.toHaveBeenCalled();
    expect(repo.softDelete).not.toHaveBeenCalled();
  });
});

describe('activities', () => {
  const reorder = () => api
    .patch(`${itineraryPath}/activities/reorder`)
    .send({ items: [{ id: ACTIVITY_ID, dayNumber: 2, position: 1 }] });

  test('adds to the end of the day', async () => {
    repo.findActivityRaw.mockResolvedValueOnce(null);
    repo.nextPosition.mockResolvedValue(4);
    const res = await api.post(`${itineraryPath}/activities`).send({ dayNumber: 1, title: 'Lunch' });

    expect(res.status).toBe(201);
    expect(repo.insertActivity).toHaveBeenCalledWith(
      CONN, ITINERARY_ID, expect.objectContaining({ title: 'Lunch', position: 4 }),
    );
  });

  test('marks as completed', async () => {
    expect((await api.patch(activityPath).send({ isCompleted: true })).status).toBe(200);
    expect(repo.updateActivity).toHaveBeenCalledWith(CONN, ACTIVITY_ID, { isCompleted: true });
  });

  test.each([
    ['end time before the saved start time', { endTime: '08:00' }, {}, 422],
    ['stale version', { title: 'X', version: 2 }, {}, 409],
    ["another user's activity", { title: 'X' }, { user_id: OTHER_USER_ID }, 404],
    ['deleted itinerary', { title: 'X' }, { itinerary_deleted_at: DELETED }, 410],
  ])('rejects update: %s', async (_name, body, row, status) => {
    repo.findActivityRaw.mockResolvedValue(activityRow(row));
    expect((await api.patch(activityPath).send(body)).status).toBe(status);
    expect(repo.updateActivity).not.toHaveBeenCalled();
  });

  test('deletes', async () => {
    expect((await api.delete(activityPath)).status).toBe(204);
    expect(repo.softDeleteActivity).toHaveBeenCalledWith(CONN, ACTIVITY_ID);
  });

  test('reorders', async () => {
    expect((await reorder()).status).toBe(200);
    expect(repo.updateActivity).toHaveBeenCalledWith(CONN, ACTIVITY_ID, { dayNumber: 2, position: 1 });
  });

  test('cannot reorder an activity from another itinerary', async () => {
    repo.findActivityRaw.mockResolvedValue(activityRow({ itinerary_id: 'other' }));
    expect((await reorder()).status).toBe(422);
    expect(repo.updateActivity).not.toHaveBeenCalled();
  });
});
