'use strict';

jest.mock('../../src/config/database', () => require('../helpers/mocks').mockDatabase());
jest.mock('../../src/repositories/userRepository', () => require('../helpers/mocks').mockRepository('userRepository'));
jest.mock('../../src/services/imageStorageService');

const bcrypt = require('bcryptjs');
const users = require('../../src/repositories/userRepository');
const imageStorage = require('../../src/services/imageStorageService');
const { apiClient, USER_ID } = require('../helpers/fixtures');

const api = apiClient();
const user = { id: USER_ID, fullName: 'Test User', email: 'test@example.com', avatarUrl: 'https://img.test/a.png' };
const OLD_PASSWORD = 'Travel123';
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);

beforeEach(() => {
  jest.resetAllMocks();
  users.findById.mockResolvedValue(user);
  users.update.mockResolvedValue(user);
});

describe('profile', () => {
  test('updates allowed fields and ignores the rest', async () => {
    const res = await api.put('/users/me').send({ fullName: 'New Name', email: 'evil@example.com', id: 99 });
    expect(res.status).toBe(200);
    expect(users.update).toHaveBeenCalledWith(USER_ID, { fullName: 'New Name' });
  });

  test.each([
    {},
    { phone: 'abc' },
    { preferredCurrency: 'RUPEES' },
    { avatarUrl: 'nope' },
  ])('rejects %j', async (body) => {
    expect((await api.put('/users/me').send(body)).status).toBe(422);
    expect(users.update).not.toHaveBeenCalled();
  });
});

describe('password', () => {
  const change = (currentPassword, newPassword) =>
    api.put('/users/me/password').send({ currentPassword, newPassword });

  beforeEach(() => {
    users.findCredentialsById.mockResolvedValue({ id: USER_ID, password_hash: bcrypt.hashSync(OLD_PASSWORD, 4) });
  });

  test('changes it, storing only a hash', async () => {
    expect((await change(OLD_PASSWORD, 'Brandnew456')).status).toBe(200);
    const [id, hash] = users.updatePassword.mock.calls[0];
    expect(id).toBe(USER_ID);
    expect(await bcrypt.compare('Brandnew456', hash)).toBe(true);
  });

  test.each([
    ['wrong current password', 'Wrong1234', 'Brandnew456', 400],
    ['same password', OLD_PASSWORD, OLD_PASSWORD, 422],
    ['weak new password', OLD_PASSWORD, 'short', 422],
  ])('rejects %s', async (_name, current, next, status) => {
    expect((await change(current, next)).status).toBe(status);
    expect(users.updatePassword).not.toHaveBeenCalled();
  });
});

describe('profile photo', () => {
  test('uploads', async () => {
    imageStorage.uploadAvatar.mockResolvedValue({ url: 'https://img.test/new.png' });
    expect((await api.post('/users/me/avatar').attach('avatar', PNG, 'me.png')).status).toBe(200);
    expect(users.update).toHaveBeenCalledWith(USER_ID, { avatarUrl: 'https://img.test/new.png' });
  });

  test.each([
    ['fake image', (r) => r.attach('avatar', Buffer.from('<script>not an image</script>'), 'x.png'), 415],
    ['text file', (r) => r.attach('avatar', Buffer.from('hello'), 'x.txt'), 415],
    ['file over 5 MB', (r) => r.attach('avatar', Buffer.alloc(5 * 1024 * 1024 + 1), 'x.png'), 413],
    ['missing file', (r) => r, 422],
    ['wrong field name', (r) => r.attach('photo', PNG, 'x.png'), 400],
  ])('rejects %s', async (_name, attach, status) => {
    expect((await attach(api.post('/users/me/avatar'))).status).toBe(status);
    expect(imageStorage.uploadAvatar).not.toHaveBeenCalled();
  });

  test('is cleared even if the image host fails', async () => {
    imageStorage.deleteAvatar.mockRejectedValue(new Error('down'));
    expect((await api.delete('/users/me/avatar')).status).toBe(200);
    expect(users.update).toHaveBeenCalledWith(USER_ID, { avatarUrl: null });
  });
});

test('deletes the account and its photo', async () => {
  expect((await api.delete('/users/me')).status).toBe(204);
  expect(users.deleteAccount).toHaveBeenCalledWith(USER_ID);
  expect(imageStorage.deleteAvatar).toHaveBeenCalledWith(USER_ID);
});

test('registering with a photo removes the new account when the upload fails', async () => {
  users.emailExists.mockResolvedValue(false);
  users.create.mockResolvedValue({ ...user, id: 7, avatarUrl: null });
  imageStorage.uploadAvatar.mockRejectedValue(new Error('down'));

  const res = await api.anonymous
    .post('/api/register')
    .field('fullName', 'Test User')
    .field('phone', '0771234567')
    .field('email', 'a@example.com')
    .field('password', OLD_PASSWORD)
    .attach('avatar', PNG, 'me.png');

  expect(res.status).toBe(500);
  expect(users.delete).toHaveBeenCalledWith(7);
});
