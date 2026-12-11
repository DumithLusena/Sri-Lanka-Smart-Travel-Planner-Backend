'use strict';

jest.mock('../../src/repositories/userRepository');
jest.mock('../../src/repositories/passwordResetRepository');
jest.mock('../../src/services/mailService');

const request = require('supertest');
const bcrypt = require('bcryptjs');
const db = require('../../src/config/database');
const users = require('../../src/repositories/userRepository');
const resets = require('../../src/repositories/passwordResetRepository');
const mail = require('../../src/services/mailService');
const ApiError = require('../../src/utils/ApiError');
const { signToken } = require('../../src/middleware/auth');
const { createApp } = require('../../src/app');

const app = createApp();
const account = { id: 1, email: 'test@example.com', password_hash: 'x' };
const NEW_PASSWORD = 'Brandnew456';

const forgot = (email = account.email) => request(app).post('/api/forgot-password').send({ email });
const verify = (code) => request(app).post('/api/verify-reset-code').send({ email: account.email, code });
const reset = (resetToken, newPassword = NEW_PASSWORD) => request(app).post('/api/reset-password')
  .send({ resetToken, newPassword });

beforeEach(() => {
  jest.resetAllMocks();
  users.findCredentialsByEmail.mockResolvedValue(account);
  resets.recentRequests.mockResolvedValue({ lastHour: 0, lastMinute: 0 });
  resets.create.mockResolvedValue(7);
  resets.useAttempt.mockResolvedValue(true);
  resets.consume.mockResolvedValue(true);
});
afterAll(() => db.close());

describe('POST /api/forgot-password', () => {
  test('emails a 6-digit code and stores only its hash', async () => {
    const res = await forgot();

    expect(res.status).toBe(200);
    const [email, code] = mail.sendPasswordResetCode.mock.calls[0];
    expect(email).toBe(account.email);
    expect(code).toMatch(/^\d{6}$/);
    expect(resets.create.mock.calls[0][1]).not.toContain(code);
    expect(res.text).not.toContain(code);
  });

  test('rejects an email that has no account, and sends nothing', async () => {
    users.findCredentialsByEmail.mockResolvedValue(null);
    const unknown = await forgot('nobody@example.com');

    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('EMAIL_NOT_FOUND');
    expect(mail.sendPasswordResetCode).not.toHaveBeenCalled();
  });

  test.each([
    ['within a minute', { lastHour: 1, lastMinute: 1 }],
    ['after five in an hour', { lastHour: 5, lastMinute: 0 }],
  ])('does not send another code %s', async (_name, recent) => {
    resets.recentRequests.mockResolvedValue(recent);
    expect((await forgot()).status).toBe(429);
    expect(mail.sendPasswordResetCode).not.toHaveBeenCalled();
  });

  test('a failed email does not block trying again', async () => {
    mail.sendPasswordResetCode.mockRejectedValue(new ApiError(502, 'EMAIL_SEND_FAILED', 'x'));
    expect((await forgot()).status).toBe(502);
    expect(resets.remove).toHaveBeenCalledWith(7);
  });

  test('rejects an invalid email', async () => {
    expect((await forgot('nope')).status).toBe(422);
  });
});

describe('verifying the code and resetting the password', () => {
  let code;
  beforeEach(async () => {
    await forgot();
    [, code] = mail.sendPasswordResetCode.mock.calls[0];
    resets.findActive.mockResolvedValue({ id: 7, code_hash: resets.create.mock.calls[0][1] });
  });
  const wrongCode = () => (code === '000000' ? '000001' : '000000');

  test('saves the new password as a hash', async () => {
    const verified = await verify(code);
    expect(verified.status).toBe(200);
    expect(resets.consume).not.toHaveBeenCalled();

    expect((await reset(verified.body.data.resetToken)).status).toBe(200);
    const [id, userId, hash] = resets.consume.mock.calls[0];
    expect([id, userId]).toEqual([7, account.id]);
    expect(await bcrypt.compare(NEW_PASSWORD, hash)).toBe(true);
  });

  test.each([
    ['a wrong code', () => {}, wrongCode],
    ['an unknown email', () => users.findCredentialsByEmail.mockResolvedValue(null), () => code],
    ['an expired code', () => resets.findActive.mockResolvedValue(null), () => code],
    ['too many attempts', () => resets.useAttempt.mockResolvedValue(false), () => code],
  ])('rejects %s', async (_name, arrange, getCode) => {
    arrange();
    const res = await verify(getCode());
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_RESET_CODE');
    expect(res.text).not.toContain('resetToken');
  });

  test('a reset token works once, and is not a login token', async () => {
    const { resetToken } = (await verify(code)).body.data;
    const me = await request(app).get('/api/me').set('Authorization', `Bearer ${resetToken}`);
    expect(me.status).toBe(401);

    resets.consume.mockResolvedValue(false);
    expect((await reset(resetToken)).status).toBe(400);
  });

  test('a login token or made-up token cannot reset a password', async () => {
    expect((await reset(signToken(account))).status).toBe(400);
    expect((await reset('nonsense')).status).toBe(400);
    expect(resets.consume).not.toHaveBeenCalled();
  });

  test('rejects a weak password and a malformed code', async () => {
    expect((await reset('token', 'abc')).status).toBe(422);
    expect((await verify('12ab')).status).toBe(422);
  });
});
