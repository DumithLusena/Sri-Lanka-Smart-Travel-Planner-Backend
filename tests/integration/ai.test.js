'use strict';

jest.mock('../../src/config/database', () => require('../helpers/mocks').mockDatabase());
jest.mock('../../src/repositories/destinationRepository', () => require('../helpers/mocks').mockRepository('destinationRepository'));

const destinationRepo = require('../../src/repositories/destinationRepository');
const planner = require('../../src/services/aiPlannerService');
const { AiProviderError } = require('../../src/services/ai/aiErrors');
const config = require('../../src/config/env');
const { apiClient } = require('../helpers/fixtures');

const api = apiClient();
const body = {
  startLocation: 'Colombo',
  startDate: '2026-01-01',
  endDate: '2026-01-02',
  travellers: 2,
  budget: 50000,
  interests: ['tea'],
  travelStyle: 'comfort',
};
const generate = (overrides) => api.post('/ai/itinerary').send({ ...body, ...overrides });

beforeEach(() => {
  destinationRepo.findPlanningCandidates.mockResolvedValue([]);
});

test('needs a login', async () => {
  expect((await api.anonymous.post('/api/ai/itinerary').send(body)).status).toBe(401);
});

test('explains when AI is not configured', async () => {
  const res = await generate();
  expect(res.status).toBe(503);
  expect(res.body.error).toMatchObject({ code: 'AI_NOT_CONFIGURED', details: { templateAvailable: true } });
});

test('falls back to a basic plan when allowed', async () => {
  const res = await generate({ allowTemplateFallback: true });
  expect(res.status).toBe(200);
  expect(res.body.data.source).toBe('template');
});

test('passes on Retry-After and hides the provider message', async () => {
  planner.setProvider({
    generateJson: async () => {
      throw new AiProviderError('RATE_LIMITED', 'internal detail', { retryAfterSeconds: 17 });
    },
  });
  const res = await generate();
  expect(res.status).toBe(429);
  expect(res.headers['retry-after']).toBe('17');
  expect(res.text).not.toContain('internal detail');
});

test('limits how often a user can generate plans', async () => {
  let res;
  for (let i = 0; i <= config.ai.rateLimitPer15Min; i += 1) res = await generate();
  expect(res.status).toBe(429);
  expect(res.body.error.message).toMatch(/generated many itineraries/);
});
