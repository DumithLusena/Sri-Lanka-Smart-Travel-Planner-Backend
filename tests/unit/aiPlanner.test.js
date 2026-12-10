'use strict';

jest.mock('../../src/config/database', () => require('../helpers/mocks').mockDatabase());
jest.mock('../../src/repositories/destinationRepository', () => require('../helpers/mocks').mockRepository('destinationRepository'));

const destinationRepo = require('../../src/repositories/destinationRepository');
const planner = require('../../src/services/aiPlannerService');
const { createGeminiProvider } = require('../../src/services/ai/geminiProvider');
const { AiProviderError } = require('../../src/services/ai/aiErrors');
const { normalisePlan } = require('../../src/services/ai/planNormalizer');
const { buildTemplatePlan } = require('../../src/services/ai/templatePlanner');
const { buildPrompt, categorySlugsFor } = require('../../src/services/ai/promptBuilder');
const { destinationRow } = require('../helpers/fixtures');

const kandy = destinationRepo.toDestination(destinationRow());
const ella = destinationRepo.toDestination(destinationRow({ id: 2, name: 'Ella', slug: 'ella' }));

const input = {
  startLocation: 'Colombo',
  destinationIds: [],
  startDate: '2026-01-01',
  endDate: '2026-01-02',
  travellers: 2,
  budget: 100000,
  interests: ['tea'],
  travelStyle: 'comfort',
  allowTemplateFallback: false,
};

const aiPlan = () => ({
  title: 'Hills',
  days: [
    {
      dayNumber: 2,
      baseLocation: 'Ella',
      activities: [{ title: 'Hike', startTime: '14:00', endTime: '9:00', estimatedCostLkr: -5 }],
    },
    {
      dayNumber: 1,
      baseLocation: 'Kandy',
      activities: [
        { title: 'Temple', startTime: '9:00', endTime: '11:00', estimatedCostLkr: 1500, activityType: 'magic' },
        { description: 'no title, so it is dropped' },
      ],
    },
  ],
});

describe('normalisePlan', () => {
  const context = { startDate: '2026-01-01', days: 2, budget: 100000, destinations: [kandy, ella] };

  test('sorts days, adds dates and links destinations', () => {
    const plan = normalisePlan(aiPlan(), context);
    expect(plan.days).toMatchObject([
      { dayNumber: 1, date: '2026-01-01', baseLocation: 'Kandy', destinationId: 1 },
      { dayNumber: 2, date: '2026-01-02', baseLocation: 'Ella', destinationId: 2 },
    ]);
    expect(plan).toMatchObject({ estimatedTotalCost: 1500, destinationIds: [1, 2], verified: false, warnings: [] });
  });

  test('repairs or drops bad activities', () => {
    const [day1, day2] = normalisePlan(aiPlan(), context).days;
    expect(day1.activities).toHaveLength(1);
    expect(day1.activities[0]).toMatchObject({ startTime: '09:00', endTime: '11:00', activityType: 'activity' });
    expect(day2.activities[0]).toMatchObject({ startTime: '14:00', endTime: null, estimatedCost: 0 });
  });

  test('trims extra days and warns', () => {
    const plan = normalisePlan(aiPlan(), { ...context, days: 1 });
    expect(plan.days).toHaveLength(1);
    expect(plan.warnings[0]).toMatch(/trimmed/);
  });

  test('warns about missing days and going over budget', () => {
    expect(normalisePlan(aiPlan(), { ...context, days: 3 }).warnings[0]).toMatch(/2 of 3 days/);
    expect(normalisePlan(aiPlan(), { ...context, budget: 100 }).warnings[0]).toMatch(/above your budget/);
  });

  test.each([
    ['nothing in it', null],
    ['no days', { title: 'x', days: [] }],
    ['no activities', { title: 'x', days: [{ dayNumber: 1, activities: [] }] }],
  ])('rejects a plan with %s', (_name, raw) => {
    expect(() => normalisePlan(raw, context)).toThrow();
  });
});

describe('buildTemplatePlan', () => {
  test('moves through destinations using their recommended stay', () => {
    const plan = buildTemplatePlan(input, 4, [kandy, ella]);
    expect(plan.days.map((d) => d.baseLocation)).toEqual(['Kandy', 'Kandy', 'Ella', 'Ella']);
    expect(plan.days.map((d) => d.date)).toEqual(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04']);
    expect(plan.estimatedTotalCost).toBe(plan.days.reduce((s, d) => s + d.estimatedCost, 0));
  });

  test('luxury costs more than budget style', () => {
    const cost = (travelStyle) => buildTemplatePlan({ ...input, travelStyle }, 2, [kandy]).estimatedTotalCost;
    expect(cost('luxury')).toBeGreaterThan(cost('budget'));
  });

  test('works with no destinations', () => {
    expect(buildTemplatePlan(input, 2, [])).toMatchObject({ days: [], estimatedTotalCost: 0 });
  });
});

describe('prompt', () => {
  test('includes the trip requirements and destinations', () => {
    const prompt = buildPrompt({ ...input, notes: 'vegetarian' }, 2, [kandy]);
    for (const text of ['Colombo', 'exactly 2 days', 'LKR 100000', 'vegetarian', 'Kandy']) {
      expect(prompt).toContain(text);
    }
  });

  test('categorySlugsFor removes duplicates', () => {
    expect(categorySlugsFor(['culture', 'history', 'tea'])).toEqual(['cultural-heritage', 'hill-country']);
  });
});

describe('gemini provider', () => {
  const answer = (text) => ({
    ok: true,
    status: 200,
    json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
  });
  const failure = (status, headers = {}) => ({
    ok: false,
    status,
    headers: new Headers(headers),
    json: async () => ({ error: { message: 'failed' } }),
  });
  const provider = (fetchImpl, overrides = {}) => createGeminiProvider({
    apiKey: 'key',
    model: 'main',
    fallbackModel: 'backup',
    apiBase: 'https://ai.test',
    timeoutMs: 1000,
    fetchImpl,
    ...overrides,
  });
  const call = (p) => p.generateJson({ systemInstruction: 's', prompt: 'p' });

  test.each([
    ['plain JSON', '{"a":1}'],
    ['JSON in a code fence', '```json\n{"a":1}\n```'],
    ['JSON with text around it', 'Here you go: {"a":1} enjoy'],
  ])('reads %s', async (_name, text) => {
    await expect(call(provider(async () => answer(text)))).resolves.toEqual({ data: { a: 1 }, model: 'main' });
  });

  test('sends the key in a header, not in the URL', async () => {
    const fetchImpl = jest.fn(async () => answer('{"a":1}'));
    await call(provider(fetchImpl));

    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://ai.test/models/main:generateContent');
    expect(options.headers['x-goog-api-key']).toBe('key');
  });

  test.each([404, 429, 500])('tries the backup model after HTTP %i', async (status) => {
    const fetchImpl = jest.fn().mockResolvedValueOnce(failure(status)).mockResolvedValueOnce(answer('{"a":1}'));
    await expect(call(provider(fetchImpl))).resolves.toMatchObject({ model: 'backup' });
  });

  test('does not try the backup model when the key is wrong', async () => {
    const fetchImpl = jest.fn(async () => failure(403));
    await expect(call(provider(fetchImpl))).rejects.toMatchObject({ code: 'AUTH_FAILED' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test('passes on the retry delay when rate limited', async () => {
    const limited = provider(async () => failure(429, { 'retry-after': '17' }));
    await expect(call(limited)).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 17 });
  });

  test('times out', async () => {
    const hang = (_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    });
    await expect(call(provider(hang, { timeoutMs: 20 }))).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  const offline = async () => {
    throw new Error('offline');
  };
  const blocked = async () => ({ ok: true, json: async () => ({ promptFeedback: { blockReason: 'SAFETY' } }) });

  test.each([
    ['a network failure', offline, {}, 'UNREACHABLE'],
    ['text that is not JSON', async () => answer('sorry'), {}, 'INVALID_RESPONSE'],
    ['a missing API key', async () => answer('{}'), { apiKey: '' }, 'NOT_CONFIGURED'],
    ['a blocked prompt', blocked, {}, 'BLOCKED'],
  ])('reports %s', async (_name, fetchImpl, overrides, code) => {
    await expect(call(provider(fetchImpl, overrides))).rejects.toMatchObject({ code });
  });
});

describe('generate', () => {
  const generateJson = jest.fn();

  beforeEach(() => {
    jest.resetAllMocks();
    destinationRepo.findPlanningCandidates.mockResolvedValue([kandy, ella]);
    planner.setProvider({ name: 'fake', model: 'fake-model', isConfigured: () => true, generateJson });
  });

  test('returns the AI plan', async () => {
    generateJson.mockResolvedValue({ data: aiPlan(), model: 'fake-model' });
    await expect(planner.generate(input)).resolves.toMatchObject({
      source: 'ai', model: 'fake-model', plan: { title: 'Hills' },
    });
  });

  test('retries once when the plan is invalid', async () => {
    generateJson
      .mockResolvedValueOnce({ data: {}, model: 'm' })
      .mockResolvedValueOnce({ data: aiPlan(), model: 'm' });
    await expect(planner.generate(input)).resolves.toMatchObject({ source: 'ai' });
    expect(generateJson).toHaveBeenCalledTimes(2);
  });

  test('gives up after two invalid plans', async () => {
    generateJson.mockResolvedValue({ data: {}, model: 'm' });
    await expect(planner.generate(input)).rejects.toMatchObject({ status: 502, code: 'AI_INVALID_RESPONSE' });
    expect(generateJson).toHaveBeenCalledTimes(2);
  });

  test('uses the template only when the user allows it', async () => {
    generateJson.mockRejectedValue(new AiProviderError('TIMEOUT', 'slow'));
    await expect(planner.generate(input)).rejects.toMatchObject({ status: 504, code: 'AI_TIMEOUT' });
    await expect(planner.generate({ ...input, allowTemplateFallback: true }))
      .resolves.toMatchObject({ source: 'template', fallbackReason: 'TIMEOUT' });
  });

  test('does not hide programming errors behind the template', async () => {
    generateJson.mockRejectedValue(new TypeError('bug'));
    await expect(planner.generate({ ...input, allowTemplateFallback: true })).rejects.toThrow('bug');
  });
});
