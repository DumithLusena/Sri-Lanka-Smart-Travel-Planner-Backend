'use strict';

const bcrypt = require('bcrypt');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');
const userRepo = require('../repositories/userRepository');
const { signToken } = require('../middleware/auth');

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', config.auth.saltRounds);

function session(user) {
  return { token: signToken(user), tokenType: 'Bearer', expiresIn: config.auth.jwtExpiresIn, user };
}

async function register({ fullName, email, password }) {
  if (await userRepo.emailExists(email)) {
    throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
  }
  const passwordHash = await bcrypt.hash(password, config.auth.saltRounds);
  try {
    const user = await userRepo.create({ fullName, email, passwordHash });
    return session(user);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
    }
    throw err;
  }
}

async function login({ email, password }) {
  const creds = await userRepo.findCredentialsByEmail(email);
  const valid = await bcrypt.compare(password, creds ? creds.password_hash : DUMMY_HASH);
  if (!creds || !valid) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password');
  }
  return session(await userRepo.findById(creds.id));
}

async function me(userId) {
  const user = await userRepo.findById(userId);
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  return user;
}

async function updateProfile(userId, fields) {
  await me(userId);
  return userRepo.update(userId, fields);
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const creds = await userRepo.findCredentialsById(userId);
  if (!creds) throw ApiError.unauthorized('Account no longer exists');
  if (!(await bcrypt.compare(currentPassword, creds.password_hash))) {
    throw new ApiError(400, 'INVALID_PASSWORD', 'Current password is incorrect');
  }
  if (await bcrypt.compare(newPassword, creds.password_hash)) {
    throw ApiError.validation([{ field: 'newPassword', message: 'New password must be different from the current one' }]);
  }
  await userRepo.updatePassword(userId, await bcrypt.hash(newPassword, config.auth.saltRounds));
}

module.exports = { register, login, me, updateProfile, changePassword };