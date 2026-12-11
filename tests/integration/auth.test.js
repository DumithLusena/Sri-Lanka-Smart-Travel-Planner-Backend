'use strict';

jest.mock('../../src/repositories/userRepository');

const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../../src/config/env');
const db = require('../../src/config/database');
const users = require('../../src/repositories/userRepository');
const { createApp } = require('../../src/app');

const app = createApp();
const SECRET = config.auth.jwtSecret;
const PASSWORD = 'Travel123';
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);
const user = { id: 1, fullName: 'Test User', email: 'test@example.com', phone: '+94 77 123 4567', avatarUrl: null };
const credentials = { id: 1, email: user.email, password_hash: PASSWORD_HASH };
const validBody = { fullName: user.fullName, email: user.email, phone: user.phone, password: PASSWORD };

const register = (body) => request(app).post('/api/register').send(body);
const login = (body) => request(app).post('/api/login').send(body);
const me = (token) => {
  const req = request(app).get('/api/me');
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

beforeEach(() => jest.resetAllMocks());
afterAll(() => db.close());

describe('POST /api/register', () => {
  beforeEach(() => {
    users.emailExists.mockResolvedValue(false);
    users.create.mockResolvedValue(user);
  });

  test('creates the account and returns a token', async () => {
    const res = await register(validBody);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ success: true, data: { tokenType: 'Bearer', user } });
    expect(jwt.verify(res.body.data.token, SECRET)).toMatchObject({ sub: '1', email: user.email });
  });

  test('stores a hash, never the plain password', async () => {
    const res = await register(validBody);

    const saved = users.create.mock.calls[0][0];
    expect(saved).not.toHaveProperty('password');
    expect(await bcrypt.compare(PASSWORD, saved.passwordHash)).toBe(true);
    expect(res.text).not.toContain(PASSWORD);
    expect(res.text).not.toContain(saved.passwordHash);
  });

  test('saves the mobile number', async () => {
    await register(validBody);
    expect(users.create).toHaveBeenCalledWith(expect.objectContaining({ phone: user.phone }));
  });

  test('normalizes the email', async () => {
    await register({ ...validBody, email: '  TEST@Example.com ' });
    expect(users.create).toHaveBeenCalledWith(expect.objectContaining({ email: 'test@example.com' }));
  });

  test('rejects an email that is already registered', async () => {
    users.emailExists.mockResolvedValue(true);
    const res = await register(validBody);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
    expect(users.create).not.toHaveBeenCalled();
  });

  test('handles two registrations racing for the same email', async () => {
    users.create.mockRejectedValue(Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }));
    const res = await register(validBody);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  test.each([
    ['invalid email', { email: 'not-an-email' }, 'email'],
    ['missing email', { email: undefined }, 'email'],
    ['short password', { password: 'abc1234' }, 'password'],
    ['password without a number', { password: 'abcdefgh' }, 'password'],
    ['password without a letter', { password: '12345678' }, 'password'],
    ['missing phone', { phone: undefined }, 'phone'],
    ['blank phone', { phone: '   ' }, 'phone'],
    ['invalid phone', { phone: '-------' }, 'phone'],
    ['short name', { fullName: 'A' }, 'fullName'],
  ])('rejects %s', async (_name, overrides, field) => {
    const res = await register({ ...validBody, ...overrides });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.field)).toContain(field);
    expect(users.create).not.toHaveBeenCalled();
  });
});

describe('POST /api/login', () => {
  beforeEach(() => {
    users.findCredentialsByEmail.mockResolvedValue(credentials);
    users.findById.mockResolvedValue(user);
  });

  test('logs in, and the token works on a protected route', async () => {
    const res = await login({ email: user.email, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.text).not.toContain(PASSWORD_HASH);

    const profile = await me(res.body.data.token);
    expect(profile.status).toBe(200);
    expect(profile.body.data).toEqual(user);
  });

  test('gives the same error for a wrong password and an unknown email', async () => {
    const wrong = await login({ email: user.email, password: 'Wrong1234' });
    users.findCredentialsByEmail.mockResolvedValue(null);
    const unknown = await login({ email: 'nobody@example.com', password: PASSWORD });

    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  test('rejects a missing password', async () => {
    expect((await login({ email: user.email })).status).toBe(422);
  });

  test('rejects malformed JSON', async () => {
    const res = await request(app).post('/api/login').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
  });
});

describe('GET /api/me', () => {
  const sign = (secret, options = {}) => jwt.sign({ email: user.email }, secret, { subject: '1', ...options });

  test.each([
    ['no token', () => undefined, 'UNAUTHORIZED'],
    ['a nonsense token', () => 'abc.def.ghi', 'INVALID_TOKEN'],
    ['a token signed with another secret', () => sign('attacker-secret'), 'INVALID_TOKEN'],
    ['an expired token', () => sign(SECRET, { expiresIn: -10 }), 'TOKEN_EXPIRED'],
    ['an unsigned token', () => sign('', { algorithm: 'none' }), 'INVALID_TOKEN'],
    ['a token with a bad user id', () => sign(SECRET, { subject: 'admin' }), 'INVALID_TOKEN'],
  ])('rejects %s', async (_name, makeToken, code) => {
    const res = await me(makeToken());

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe(code);
    expect(users.findById).not.toHaveBeenCalled();
  });

  test('rejects a valid token when the account was deleted', async () => {
    users.findById.mockResolvedValue(null);
    expect((await me(sign(SECRET))).status).toBe(401);
  });
});

describe('protected routes need a token', () => {
  const id = '11111111-1111-4111-8111-111111111111';

  test.each([
    ['get', `/api/trips/${id}/expenses`],
    ['post', `/api/trips/${id}/expenses`],
    ['get', `/api/expenses/${id}`],
    ['delete', `/api/expenses/${id}`],
  ])('%s %s', async (method, path) => {
    expect((await request(app)[method](path)).status).toBe(401);
  });
});
