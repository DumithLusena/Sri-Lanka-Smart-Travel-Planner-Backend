'use strict';

const userRepo = require('../repositories/userRepository');
const imageStorage = require('./imageStorageService');
const ApiError = require('../utils/ApiError');
const config = require('../config/env');

async function requireUser(userId) {
  const user = await userRepo.findById(userId);
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  return user;
}

async function setAvatar(userId, file) {
  await requireUser(userId);
  const { url } = await imageStorage.uploadAvatar(file.buffer, userId);
  return userRepo.update(userId, { avatarUrl: url });
}

async function removeAvatar(userId) {
  const user = await requireUser(userId);
  if (user.avatarUrl) {
    try {
      await imageStorage.deleteAvatar(userId);
    } catch (err) {
      if (!config.isTest) console.warn('[avatar] could not delete Cloudinary image:', err.message);
    }
  }
  return userRepo.update(userId, { avatarUrl: null });
}

module.exports = { setAvatar, removeAvatar };
