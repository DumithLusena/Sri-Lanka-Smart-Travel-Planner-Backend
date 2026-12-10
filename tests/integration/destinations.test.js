'use strict';

jest.mock('../../src/config/database', () => require('../helpers/mocks').mockDatabase());
jest.mock('../../src/repositories/destinationRepository', () => require('../helpers/mocks').mockRepository('destinationRepository'));
jest.mock('../../src/repositories/savedRepository', () => require('../helpers/mocks').mockRepository('savedRepository'));

const destinationRepo = require('../../src/repositories/destinationRepository');
const savedRepo = require('../../src/repositories/savedRepository');
const { apiClient, destinationRow, USER_ID } = require('../helpers/fixtures');

const api = apiClient();

beforeEach(() => {
  jest.resetAllMocks();
  savedRepo.ids.mockResolvedValue(new Set([1]));
  destinationRepo.list.mockResolvedValue({ items: [], total: 45 });
});

describe('destinations', () => {
  test('can be browsed without logging in, with paging info', async () => {
    const res = await api.anonymous.get('/api/destinations?page=2&limit=20&featured=true');
    expect(res.status).toBe(200);
    expect(res.body.meta).toEqual({ page: 2, limit: 20, total: 45, totalPages: 3 });
    expect(destinationRepo.list).toHaveBeenCalledWith(
      expect.objectContaining({ featured: true, sort: 'popular' }), new Set(),
    );
  });

  test.each(['limit=101', 'page=0', 'sort=cheapest', 'featured=maybe'])('rejects ?%s', async (queryString) => {
    expect((await api.get(`/destinations?${queryString}`)).status).toBe(422);
  });

  test('shows whether the user saved it', async () => {
    destinationRepo.findByIdOrSlug.mockResolvedValue(destinationRow());
    const loggedIn = await api.get('/destinations/kandy');
    const anonymous = await api.anonymous.get('/api/destinations/kandy');

    expect(loggedIn.body.data).toMatchObject({ isSaved: true, highlights: ['Temple of the Tooth'] });
    expect(anonymous.body.data.isSaved).toBe(false);
  });

  test('unknown destination', async () => {
    destinationRepo.findByIdOrSlug.mockResolvedValue(null);
    expect((await api.get('/destinations/atlantis')).status).toBe(404);
  });

  test.each(['featured', 'popular'])('/destinations/%s is not treated as a slug', async (path) => {
    expect((await api.get(`/destinations/${path}`)).status).toBe(200);
    expect(destinationRepo.findByIdOrSlug).not.toHaveBeenCalled();
  });

  test('lists categories', async () => {
    destinationRepo.listCategories.mockResolvedValue([
      { id: 1, name: 'Beaches', slug: 'b', icon: 'i', description: 'd', sort_order: 1, destination_count: '7' },
    ]);
    expect((await api.get('/categories')).body.data).toMatchObject([
      { name: 'Beaches', sortOrder: 1, destinationCount: 7 },
    ]);
  });
});

describe('saved destinations', () => {
  test.each([
    [true, 201],
    [false, 200],
  ])('saving (new: %s) returns %i', async (created, status) => {
    destinationRepo.existingIds.mockResolvedValue(new Set([1]));
    savedRepo.add.mockResolvedValue(created);
    expect((await api.put('/saved/1')).status).toBe(status);
    expect(savedRepo.add).toHaveBeenCalledWith(USER_ID, 1);
  });

  test('cannot save an unknown destination', async () => {
    destinationRepo.existingIds.mockResolvedValue(new Set());
    expect((await api.put('/saved/999')).status).toBe(404);
    expect(savedRepo.add).not.toHaveBeenCalled();
  });

  test('unsaves', async () => {
    savedRepo.remove.mockResolvedValue(true);
    expect((await api.delete('/saved/1')).body.data).toEqual({ destinationId: 1, saved: false, removed: true });
  });

  test('lists in saved order', async () => {
    savedRepo.listDestinationIdsOrdered.mockResolvedValue([
      { destinationId: 2, savedAt: '2026-01-02 00:00:00' },
      { destinationId: 1, savedAt: '2026-01-01 00:00:00' },
    ]);
    destinationRepo.findByIds.mockResolvedValue([destinationRow({ id: 1 }), destinationRow({ id: 2 })]);
    expect((await api.get('/saved')).body.data.map((d) => d.id)).toEqual([2, 1]);
  });

  test('needs a login', async () => {
    expect((await api.anonymous.get('/api/saved')).status).toBe(401);
  });
});
