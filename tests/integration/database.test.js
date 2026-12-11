'use strict';

const { randomUUID } = require('crypto');
const config = require('../../src/config/env');

const canRunDatabaseTests =
  config.db.database.endsWith('_test') && ['127.0.0.1', 'localhost'].includes(config.db.host);

if (!canRunDatabaseTests) {
  console.warn('Skipping database integration tests: use a local database whose name ends with "_test".');
}

const describeDatabase = canRunDatabaseTests ? describe : describe.skip;

const db = require('../../src/config/database');
const destinationRepo = require('../../src/repositories/destinationRepository');
const { apiClient } = require('../helpers/fixtures');

const PASSWORD = 'Travel123';
const anonymous = apiClient().anonymous;
const createdUserIds = [];
let alice;
let bob;

const newEmail = () => `dbtest-${randomUUID()}@example.com`;

async function register(email = newEmail()) {
  const res = await anonymous.post('/api/register').send({ fullName: 'Database Test', email, phone: '0771234567', password: PASSWORD });
  if (res.status === 201) createdUserIds.push(res.body.data.user.id);
  return res;
}

async function newUser() {
  const { user } = (await register()).body.data;
  return { ...user, api: apiClient(user) };
}

async function newTrip(user, overrides = {}) {
  const res = await user.api.post('/trips').send({
    title: 'Test trip', startDate: '2026-01-01', endDate: '2026-01-10', budget: 10000, ...overrides,
  });
  expect(res.status).toBe(201);
  return res.body.data;
}

async function newExpense(user, tripId, overrides = {}) {
  const res = await user.api.post(`/trips/${tripId}/expenses`).send({
    category: 'food', title: 'Lunch', amount: 500, expenseDate: '2026-01-02', ...overrides,
  });
  expect(res.status).toBe(201);
  return res.body.data;
}

const countRows = async (table, column, value) =>
  Number((await db.query(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`, [value]))[0].n);

beforeAll(async () => {
  alice = await newUser();
  bob = await newUser();
});

afterAll(async () => {
  try {
    for (const id of createdUserIds) await db.query('DELETE FROM users WHERE id = ?', [id]);
  } finally {
    await db.close();
  }
});

describeDatabase('accounts', () => {
  test('register, then log in', async () => {
    const res = await anonymous.post('/api/login').send({ email: alice.email.toUpperCase(), password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ id: alice.id, preferredCurrency: 'LKR' });
  });

  test('two registrations at once with the same email create one account', async () => {
    const email = newEmail();
    const results = await Promise.all([register(email), register(email)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await countRows('users', 'email', email)).toBe(1);
  });

  test('updates the profile', async () => {
    const changes = { fullName: 'සමන් පෙරේරා', bio: 'Loves 🌴', country: 'Sri Lanka' };
    await alice.api.put('/users/me').send(changes);
    expect((await alice.api.get('/users/me')).body.data).toMatchObject(changes);
  });

  test('timestamps are in UTC', async () => {
    const { createdAt } = (await alice.api.get('/users/me')).body.data;
    expect(Math.abs(Date.now() - Date.parse(createdAt))).toBeLessThan(5 * 60 * 1000);
  });

  test('changes the password', async () => {
    const user = await newUser();
    const login = async (password) => (await anonymous.post('/api/login').send({ email: user.email, password })).status;

    await user.api.put('/users/me/password').send({ currentPassword: PASSWORD, newPassword: 'Brandnew456' });
    expect(await login(PASSWORD)).toBe(401);
    expect(await login('Brandnew456')).toBe(200);
  });

  test('resets a forgotten password with a code that works once', async () => {
    const user = await newUser();
    const log = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const forgot = () => anonymous.post('/api/forgot-password').send({ email: user.email });
    expect((await forgot()).status).toBe(200);
    expect((await forgot()).status).toBe(429);
    expect(log).toHaveBeenCalledTimes(1);
    const code = log.mock.calls[0][0].match(/(\d{6})$/)[1];
    log.mockRestore();

    const verified = await anonymous.post('/api/verify-reset-code').send({ email: user.email, code });
    const { resetToken } = verified.body.data;
    const reset = async () => (await anonymous.post('/api/reset-password')
      .send({ resetToken, newPassword: 'Brandnew456' })).status;
    expect(await reset()).toBe(200);
    expect(await reset()).toBe(400);
    const login = await anonymous.post('/api/login').send({ email: user.email, password: 'Brandnew456' });
    expect(login.status).toBe(200);
  });

  test('a reset code stops working after five wrong guesses or three minutes', async () => {
    const user = await newUser();
    const log = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await anonymous.post('/api/forgot-password').send({ email: user.email });
    const code = log.mock.calls[0][0].match(/(\d{6})$/)[1];
    log.mockRestore();
    const wrong = code === '000000' ? '000001' : '000000';
    const verify = async (value) => (await anonymous.post('/api/verify-reset-code')
      .send({ email: user.email, code: value })).status;

    for (let i = 0; i < 5; i += 1) expect(await verify(wrong)).toBe(400);
    expect(await verify(code)).toBe(400);

    await db.query(
      'UPDATE password_resets SET attempts = 0, created_at = created_at - INTERVAL 4 MINUTE WHERE user_id = ?',
      [user.id],
    );
    expect(await verify(code)).toBe(400);
  });

  test('deleting an account deletes all its data', async () => {
    const user = await newUser();
    const trip = await newTrip(user, { destinationIds: [1] });
    await newExpense(user, trip.id);
    await user.api.put('/saved/1');

    expect((await user.api.delete('/users/me')).status).toBe(204);
    expect(await countRows('users', 'id', user.id)).toBe(0);
    expect(await countRows('trips', 'user_id', user.id)).toBe(0);
    expect(await countRows('expenses', 'trip_id', trip.id)).toBe(0);
    expect(await countRows('trip_destinations', 'trip_id', trip.id)).toBe(0);
    expect(await countRows('saved_destinations', 'user_id', user.id)).toBe(0);
  });
});

describeDatabase('destinations', () => {
  let all;
  const find = async (query) => (await anonymous.get('/api/destinations').query({ limit: 100, ...query })).body;

  beforeAll(async () => {
    all = (await find()).data;
  });

  test('the test data is loaded', async () => {
    expect(all.length).toBeGreaterThanOrEqual(20);
    expect(all[0].highlights).toEqual(expect.arrayContaining([expect.any(String)]));
    expect((await anonymous.get('/api/categories')).body.data.length).toBeGreaterThanOrEqual(5);
  });

  test.each([
    ['province', { province: 'Central' }, (d) => d.province === 'Central'],
    ['category slug', { category: 'beaches-coast' }, (d) => d.category.slug === 'beaches-coast'],
    ['category id', { category: '2' }, (d) => d.category.id === 2],
    ['featured', { featured: 'true' }, (d) => d.isFeatured],
    ['two filters', { featured: 'true', province: 'Southern' }, (d) => d.isFeatured && d.province === 'Southern'],
  ])('filters by %s', async (_name, query, matches) => {
    const expected = all.filter(matches).map((d) => d.id);
    const { data, meta } = await find(query);
    expect(expected.length).toBeGreaterThan(0);
    expect(data.map((d) => d.id)).toEqual(expected);
    expect(meta.total).toBe(expected.length);
  });

  test('searches without caring about upper or lower case', async () => {
    expect((await find({ search: 'SIGIRIYA' })).data.map((d) => d.slug)).toContain('sigiriya');
  });

  test.each(["' OR 1=1 -- ", '_', '%%%'])('treats %j as plain search text', async (search) => {
    const contains = (d) => [d.name, d.shortDescription, d.province, d.district, d.category.name]
      .some((text) => text.includes(search.trim()));
    expect((await find({ search })).data).toHaveLength(all.filter(contains).length);
  });

  test.each([
    ['popular', 'popularityScore'],
    ['rating', 'rating'],
  ])('sorts by %s, highest first', async (sort, field) => {
    const values = (await find({ sort })).data.map((d) => d[field]);
    expect(values).toEqual([...values].sort((a, b) => b - a));
  });

  test('pages cover everything without repeats', async () => {
    const ids = [];
    for (let page = 1; page <= Math.ceil(all.length / 10); page += 1) {
      ids.push(...(await find({ page, limit: 10 })).data.map((d) => d.id));
    }
    expect(ids).toEqual(all.map((d) => d.id));
  });

  test('can be opened by id or slug', async () => {
    const { id, slug } = all[0];
    expect((await anonymous.get(`/api/destinations/${id}`)).body.data.slug).toBe(slug);
    expect((await anonymous.get(`/api/destinations/${slug}`)).body.data.id).toBe(id);
    expect((await anonymous.get('/api/destinations/no-such-place')).status).toBe(404);
  });

  test('AI planning puts chosen places first, then the preferred region', async () => {
    const leastPopular = all[all.length - 1];
    const found = await destinationRepo.findPlanningCandidates({
      ids: [leastPopular.id], region: 'Eastern', categorySlugs: ['cultural-heritage'], limit: 5,
    });
    expect(found).toHaveLength(5);
    expect(found[0].id).toBe(leastPopular.id);
    expect(found[1].province).toBe('Eastern');
  });
});

describeDatabase('saved destinations', () => {
  test('saves once, stays private and can be removed', async () => {
    const savedIds = async (user) => (await user.api.get('/saved')).body.data.map((d) => d.id);

    expect((await alice.api.put('/saved/1')).status).toBe(201);
    expect((await alice.api.put('/saved/1')).status).toBe(200);
    expect(await savedIds(alice)).toEqual([1]);
    expect(await savedIds(bob)).toEqual([]);

    await alice.api.delete('/saved/1');
    expect(await savedIds(alice)).toEqual([]);
  });
});

describeDatabase('trips', () => {
  test('saves and reads back every field', async () => {
    const { id } = await newTrip(alice, {
      title: 'Kandha Udarata', budget: 12345.67, travellers: 3, currency: 'USD', destinationIds: [3, 1, 2],
    });
    expect((await alice.api.get(`/trips/${id}`)).body.data).toMatchObject({
      title: 'Kandha Udarata',
      startDate: '2026-01-01',
      endDate: '2026-01-10',
      durationDays: 10,
      budget: 12345.67,
      travellers: 3,
      currency: 'USD',
      destinationIds: [3, 1, 2],
      totalSpent: 0,
      version: 1,
    });
  });

  test('each update raises the version, and an old version is refused', async () => {
    const { id } = await newTrip(alice);
    const first = await alice.api.patch(`/trips/${id}`).send({ title: 'First', version: 1 });
    const second = await alice.api.patch(`/trips/${id}`).send({ title: 'Second', version: 1 });

    expect(first.body.data.version).toBe(2);
    expect(second.status).toBe(409);
    expect((await alice.api.get(`/trips/${id}`)).body.data.title).toBe('First');
  });

  test('adds, ignores repeats of and removes destinations', async () => {
    const { id } = await newTrip(alice, { destinationIds: [1] });
    const add = async () => (await alice.api.post(`/trips/${id}/destinations`).send({ destinationId: 2 })).body.data;

    expect(await add()).toMatchObject({ destinationIds: [1, 2], version: 2 });
    expect(await add()).toMatchObject({ destinationIds: [1, 2], version: 2 });
    const removed = await alice.api.delete(`/trips/${id}/destinations/1`);
    expect(removed.body.data).toMatchObject({ destinationIds: [2], version: 3 });
  });

  test('an update that fails half way is rolled back', async () => {
    const { id } = await newTrip(alice, { title: 'Original' });
    const res = await alice.api.patch(`/trips/${id}`).send({ title: 'Changed', destinationIds: [999999] });

    expect(res.status).toBe(422);
    expect((await alice.api.get(`/trips/${id}`)).body.data).toMatchObject({ title: 'Original', version: 1 });
  });

  test("one user cannot see or change another user's trip", async () => {
    const { id } = await newTrip(alice);
    const path = `/trips/${id}`;

    expect((await bob.api.get(path)).status).toBe(404);
    expect((await bob.api.patch(path).send({ title: 'Hacked' })).status).toBe(404);
    expect((await bob.api.delete(path)).status).toBe(404);
    expect((await bob.api.get(`${path}/expenses`)).status).toBe(404);
    expect((await bob.api.get('/trips')).body.data).toEqual([]);
    expect((await alice.api.get(path)).status).toBe(200);
  });

  test('deleting a trip also deletes its expenses and itinerary', async () => {
    const { id } = await newTrip(alice);
    const expense = await newExpense(alice, id);
    const itinerary = (await alice.api.post(`/trips/${id}/itinerary`).send({
      title: 'Plan', activities: [{ dayNumber: 1, title: 'Walk' }],
    })).body.data;

    expect((await alice.api.delete(`/trips/${id}`)).status).toBe(204);
    expect((await alice.api.get(`/trips/${id}`)).status).toBe(410);
    expect((await alice.api.get(`/expenses/${expense.id}`)).status).toBe(410);
    expect((await alice.api.get(`/itineraries/${itinerary.id}`)).status).toBe(410);
    expect((await alice.api.patch(`/activities/${itinerary.activities[0].id}`).send({ title: 'X' })).status).toBe(410);
    expect((await alice.api.get('/trips')).body.data.map((t) => t.id)).not.toContain(id);
  });
});

describeDatabase('expenses', () => {
  test('totals are exact and ignore deleted expenses', async () => {
    const { id } = await newTrip(alice, { budget: 1000 });
    await newExpense(alice, id, { amount: 0.1 });
    await newExpense(alice, id, { amount: 0.2, expenseDate: '2026-01-03' });
    await newExpense(alice, id, { amount: 600, category: 'transport' });
    const deleted = await newExpense(alice, id, { amount: 5000 });
    expect((await alice.api.delete(`/expenses/${deleted.id}`)).status).toBe(204);

    const summary = (await alice.api.get(`/trips/${id}/expenses/summary`)).body.data;
    expect(summary).toMatchObject({
      totalSpent: 600.3,
      remaining: 399.7,
      isOverBudget: false,
      byDate: [{ date: '2026-01-02', total: 600.1 }, { date: '2026-01-03', total: 0.2 }],
    });
    expect(summary.byCategory.find((c) => c.category === 'food')).toMatchObject({ total: 0.3, count: 2 });
    expect((await alice.api.get(`/trips/${id}`)).body.data.totalSpent).toBe(600.3);
  });

  test('lists the newest date first', async () => {
    const { id } = await newTrip(alice);
    for (const expenseDate of ['2026-01-02', '2026-01-04', '2026-01-03']) await newExpense(alice, id, { expenseDate });
    const dates = (await alice.api.get(`/trips/${id}/expenses`)).body.data.map((e) => e.expenseDate);
    expect(dates).toEqual(['2026-01-04', '2026-01-03', '2026-01-02']);
  });

  test('updates, and can clear the notes', async () => {
    const { id } = await newTrip(alice);
    const expense = await newExpense(alice, id, { notes: 'with tip' });
    const res = await alice.api.patch(`/expenses/${expense.id}`).send({ amount: 750.5, notes: '' });
    expect(res.body.data).toMatchObject({ amount: 750.5, notes: null, title: 'Lunch', version: 2 });
  });
});

describeDatabase('itineraries', () => {
  const save = (tripId, body) => alice.api.post(`/trips/${tripId}/itinerary`).send(body);

  test('saves and reads back activities in order', async () => {
    const { id } = await newTrip(alice);
    await save(id, {
      title: 'Plan',
      source: 'ai',
      generationParams: { interests: ['tea'] },
      activities: [
        { dayNumber: 2, title: 'Train' },
        { dayNumber: 1, title: 'Temple', startTime: '09:30', destinationId: 6, estimatedCost: 1500.5 },
        { dayNumber: 1, title: 'Lunch', isCompleted: true },
      ],
    });

    const plan = (await alice.api.get(`/trips/${id}/itinerary`)).body.data;
    expect(plan).toMatchObject({ source: 'ai', generationParams: { interests: ['tea'] }, totalEstimatedCost: 1500.5 });
    expect(plan.activities).toMatchObject([
      { dayNumber: 1, position: 0, title: 'Temple', startTime: '09:30', destinationId: 6, isCompleted: false },
      { dayNumber: 1, position: 1, title: 'Lunch', startTime: null, isCompleted: true },
      { dayNumber: 2, position: 0, title: 'Train' },
    ]);
  });

  test('a new itinerary replaces the old one', async () => {
    const { id } = await newTrip(alice);
    const old = (await save(id, { title: 'Old plan' })).body.data;
    await save(id, { title: 'New plan' });

    expect((await alice.api.get(`/trips/${id}/itinerary`)).body.data.title).toBe('New plan');
    expect((await alice.api.get(`/itineraries/${old.id}`)).status).toBe(410);
  });

  test('a replacement that fails half way keeps the old one', async () => {
    const { id } = await newTrip(alice);
    await save(id, { title: 'Old plan', activities: [{ dayNumber: 1, title: 'Keep me' }] });

    const sameId = randomUUID();
    const res = await save(id, {
      title: 'Broken plan',
      activities: [{ id: sameId, dayNumber: 1, title: 'A' }, { id: sameId, dayNumber: 1, title: 'B' }],
    });

    expect(res.status).toBe(409);
    const plan = (await alice.api.get(`/trips/${id}/itinerary`)).body.data;
    expect(plan.title).toBe('Old plan');
    expect(plan.activities.map((a) => a.title)).toEqual(['Keep me']);
  });

  test('adds, reorders and deletes activities', async () => {
    const { id } = await newTrip(alice);
    const plan = (await save(id, { title: 'Plan', activities: [{ dayNumber: 1, title: 'A' }] })).body.data;
    const path = `/itineraries/${plan.id}/activities`;
    const a = plan.activities[0];
    const b = (await alice.api.post(path).send({ dayNumber: 1, title: 'B' })).body.data;
    expect(b.position).toBe(1);

    const reordered = await alice.api.patch(`${path}/reorder`).send({
      items: [{ id: b.id, dayNumber: 1, position: 0 }, { id: a.id, dayNumber: 1, position: 1 }],
    });
    expect(reordered.body.data.activities.map((x) => x.title)).toEqual(['B', 'A']);

    await alice.api.delete(`/activities/${b.id}`);
    const after = (await alice.api.get(`/itineraries/${plan.id}`)).body.data;
    expect(after.activities.map((x) => x.title)).toEqual(['A']);
  });
});

describeDatabase('offline sync', () => {
  const push = async (user, ...operations) =>
    (await user.api.post('/sync/push').send({ operations })).body.data;

  test('saves offline work in one go, and sending it again changes nothing', async () => {
    const tripId = randomUUID();
    const operations = [
      {
        opId: randomUUID(), entity: 'trip', action: 'create', entityId: tripId,
        data: { title: 'Offline trip', startDate: '2026-01-01', endDate: '2026-01-02' },
      },
      {
        opId: randomUUID(), entity: 'expense', action: 'create', entityId: randomUUID(), parentId: tripId,
        data: { category: 'food', title: 'Tea', amount: 100, expenseDate: '2026-01-01' },
      },
      { opId: randomUUID(), entity: 'saved_destination', action: 'create', entityId: '2' },
    ];

    expect((await push(alice, ...operations)).summary).toMatchObject({ applied: 3, rejected: 0 });
    expect((await push(alice, ...operations)).summary).toMatchObject({ applied: 0, duplicate: 3 });
    expect(await countRows('expenses', 'trip_id', tripId)).toBe(1);
  });

  test('an invalid saved destination id is rejected without breaking the sync', async () => {
    const data = await push(alice, {
      opId: randomUUID(), entity: 'saved_destination', action: 'create', entityId: 'not-a-number',
    });
    expect(data.results[0].status).toBe('rejected');
  });

  test('downloads only what changed, including deletions', async () => {
    const user = await newUser();
    const old = await newTrip(user, { title: 'Old' });
    const removed = await newTrip(user, { title: 'Removed' });
    const pull = async (since) => (await user.api.get('/sync/pull').query(since ? { since } : {})).body.data;

    const first = await pull();
    expect(first.trips.map((t) => t.id).sort()).toEqual([old.id, removed.id].sort());

    await new Promise((resolve) => { setTimeout(resolve, 20); });
    const { serverTime } = await pull();
    await user.api.delete(`/trips/${removed.id}`);

    const changes = await pull(serverTime);
    expect(changes.trips).toMatchObject([{ id: removed.id, deletedAt: expect.any(String) }]);
    expect((await pull()).trips.map((t) => t.id)).toEqual([old.id]);
  });

  test("does not include another user's data", async () => {
    await newTrip(alice);
    expect((await bob.api.get('/sync/pull')).body.data).toMatchObject({ trips: [], expenses: [], activities: [] });
  });
});
