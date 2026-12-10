'use strict';

jest.mock('../../src/config/database', () => require('../helpers/mocks').mockDatabase());
jest.mock('../../src/repositories/syncRepository', () => require('../helpers/mocks').mockRepository('syncRepository'));
jest.mock('../../src/repositories/tripRepository', () => require('../helpers/mocks').mockRepository('tripRepository'));
jest.mock('../../src/repositories/itineraryRepository', () => require('../helpers/mocks').mockRepository('itineraryRepository'));
jest.mock('../../src/repositories/expenseRepository', () => require('../helpers/mocks').mockRepository('expenseRepository'));
jest.mock('../../src/repositories/savedRepository', () => require('../helpers/mocks').mockRepository('savedRepository'));

const syncRepo = require('../../src/repositories/syncRepository');
const tripRepo = require('../../src/repositories/tripRepository');
const itineraryRepo = require('../../src/repositories/itineraryRepository');
const expenseRepo = require('../../src/repositories/expenseRepository');
const savedRepo = require('../../src/repositories/savedRepository');
const { apiClient, tripRow, activityRow, TRIP_ID, USER_ID, OTHER_USER_ID } = require('../helpers/fixtures');

const api = apiClient();
const OP_ID = '55555555-5555-4555-8555-555555555555';
const OP_ID_2 = '66666666-6666-4666-8666-666666666666';
const DELETED = '2026-01-03 00:00:00.000';

const operation = (overrides = {}) => ({
  opId: OP_ID,
  entity: 'trip',
  action: 'update',
  entityId: TRIP_ID,
  baseVersion: 3,
  data: { title: 'Renamed' },
  ...overrides,
});
const push = (...operations) => api.post('/sync/push').send({ operations });

beforeEach(() => {
  jest.resetAllMocks();
  syncRepo.findOperation.mockResolvedValue(null);
  syncRepo.serverTime.mockResolvedValue('2026-01-05 10:00:00.000');
  tripRepo.findRaw.mockResolvedValue(tripRow());
  tripRepo.destinationIdsFor.mockResolvedValue(new Map([[TRIP_ID, []]]));
});

describe('push', () => {
  test('applies and records an offline change', async () => {
    const { status, body } = await push(operation());
    expect(status).toBe(200);
    expect(body.data.summary).toEqual({ applied: 1, duplicate: 0, conflict: 0, rejected: 0 });
    expect(body.data.serverTime).toBe('2026-01-05T10:00:00.000Z');
    expect(tripRepo.update).toHaveBeenCalledWith('fake-conn', TRIP_ID, { title: 'Renamed' });
    expect(syncRepo.recordOperation).toHaveBeenCalledWith(
      expect.objectContaining({ opId: OP_ID, userId: USER_ID, status: 'applied' }),
    );
  });

  test('does not apply the same change twice', async () => {
    syncRepo.findOperation.mockResolvedValue({
      user_id: USER_ID, status: 'applied', result: '{"status":"applied","record":null}',
    });
    const { body } = await push(operation());
    expect(body.data.results[0]).toMatchObject({ status: 'duplicate', originalStatus: 'applied' });
    expect(tripRepo.update).not.toHaveBeenCalled();
  });

  test("does not reveal another user's operation", async () => {
    syncRepo.findOperation.mockResolvedValue({
      user_id: OTHER_USER_ID, status: 'applied', result: '{"record":"secret"}',
    });
    const { body } = await push(operation());
    expect(body.data.results[0]).toMatchObject({ status: 'rejected', reason: 'op_id_in_use' });
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  test('reports a conflict with the server copy', async () => {
    const { body } = await push(operation({ baseVersion: 2 }));
    expect(body.data.results[0]).toMatchObject({
      status: 'conflict', reason: 'version_mismatch', serverRecord: { id: TRIP_ID, version: 3 },
    });
    expect(tripRepo.update).not.toHaveBeenCalled();
  });

  test('reports an edit to a deleted trip as a conflict', async () => {
    tripRepo.findRaw.mockResolvedValue(tripRow({ deleted_at: DELETED }));
    const { body } = await push(operation());
    expect(body.data.results[0]).toMatchObject({ status: 'conflict', reason: 'deleted_on_server' });
  });

  test.each([
    ['already deleted', tripRow({ deleted_at: DELETED }), 'already_deleted'],
    ['missing', null, 'already_absent'],
  ])('deleting a trip that is %s counts as applied', async (_name, row, reason) => {
    tripRepo.findRaw.mockResolvedValue(row);
    const { body } = await push(operation({ action: 'delete' }));
    expect(body.data.results[0]).toMatchObject({ status: 'applied', reason });
  });

  test('one bad change does not block the others', async () => {
    const { body } = await push(operation({ data: { title: 'A' } }), operation({ opId: OP_ID_2 }));
    expect(body.data.results.map((r) => r.status)).toEqual(['rejected', 'applied']);
  });

  test.each(['expense', 'activity', 'itinerary'])('creating an offline %s needs a parent id', async (entity) => {
    const { body } = await push(operation({ entity, action: 'create' }));
    expect(body.data.results[0]).toMatchObject({ status: 'rejected', details: [{ field: 'parentId' }] });
  });

  test("cannot edit another user's trip", async () => {
    tripRepo.findRaw.mockResolvedValue(tripRow({ user_id: OTHER_USER_ID }));
    const { body } = await push(operation());
    expect(body.data.results[0]).toMatchObject({ status: 'rejected', reason: 'not_found' });
    expect(tripRepo.update).not.toHaveBeenCalled();
  });

  test('a server failure is not recorded, so the app can retry', async () => {
    tripRepo.findRaw.mockRejectedValue(new Error('database down'));
    expect((await push(operation())).status).toBe(500);
    expect(syncRepo.recordOperation).not.toHaveBeenCalled();
  });

  test.each([
    ['no operations', []],
    ['unknown entity', [operation({ entity: 'user' })]],
    ['over 200 operations', Array.from({ length: 201 }, () => operation())],
  ])('rejects %s', async (_name, operations) => {
    expect((await push(...operations)).status).toBe(422);
  });
});

describe('pull', () => {
  beforeEach(() => {
    tripRepo.changedSince.mockResolvedValue([tripRow()]);
    itineraryRepo.itinerariesChangedSince.mockResolvedValue([]);
    itineraryRepo.activitiesChangedSince.mockResolvedValue([activityRow()]);
    expenseRepo.changedSince.mockResolvedValue([]);
    savedRepo.ids.mockResolvedValue(new Set([4]));
  });

  test('returns everything the first time', async () => {
    const { body } = await api.get('/sync/pull');
    expect(body.data).toMatchObject({
      full: true,
      since: null,
      savedDestinationIds: [4],
      trips: [{ id: TRIP_ID }],
      activities: [{ startTime: '09:00' }],
    });
    expect(tripRepo.changedSince).toHaveBeenCalledWith(USER_ID, null);
  });

  test('then returns only newer changes', async () => {
    const { body } = await api.get('/sync/pull?since=2026-01-02T08:00:00.000Z');
    expect(body.data.full).toBe(false);
    expect(expenseRepo.changedSince).toHaveBeenCalledWith(USER_ID, '2026-01-02 08:00:00.000');
  });

  test('rejects an invalid date', async () => {
    expect((await api.get('/sync/pull?since=yesterday')).status).toBe(422);
  });
});
