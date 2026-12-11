'use strict';

const bcrypt = require('bcryptjs');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');
const userRepo = require('../repositories/userRepository');
const { signToken } = require('../middleware/auth');
const imageStorage = require('./imageStorageService');

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', config.auth.saltRounds);

function session(user) {
  return { token: signToken(user), tokenType: 'Bearer', expiresIn: config.auth.jwtExpiresIn, user };
}

async function register({ fullName, email, phone, password }, avatarFile) {
  if (await userRepo.emailExists(email)) {
    throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
  }
  const passwordHash = await bcrypt.hash(password, config.auth.saltRounds);
  try {
    const user = await userRepo.create({ fullName, email, phone, passwordHash });
    if (!avatarFile) return session(user);

    let uploadedAvatar = false;
    try {
      const { url } = await imageStorage.uploadAvatar(avatarFile.buffer, user.id);
      uploadedAvatar = true;
      const updatedUser = await userRepo.update(user.id, { avatarUrl: url });
      if (!updatedUser || !updatedUser.avatarUrl) {
        throw new ApiError(
          500,
          'AVATAR_SAVE_FAILED',
          'Could not save the profile photo. Please try again.',
        );
      }
      return session(updatedUser);
    } catch (err) {
      if (uploadedAvatar) {
        try {
          await imageStorage.deleteAvatar(user.id);
        } catch (cleanupError) {
          console.error('[auth] could not clean up registration avatar:', cleanupError.message);
        }
      }
      try {
        await userRepo.delete(user.id);
      } catch (cleanupError) {
        console.error('[auth] could not clean up incomplete registration:', cleanupError.message);
      }
      throw err;
    }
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

async function deleteAccount(userId) {
  const user = await me(userId);
  await userRepo.deleteAccount(userId);
  if (user.avatarUrl) {
    try {
      await imageStorage.deleteAvatar(userId);
    } catch (err) {
      if (!config.isTest) {
        console.warn('[auth] could not delete account avatar:', err.message);
      }
    }
  }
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

module.exports = {
  register,
  login,
  me,
  deleteAccount,
  updateProfile,
  changePassword,
};