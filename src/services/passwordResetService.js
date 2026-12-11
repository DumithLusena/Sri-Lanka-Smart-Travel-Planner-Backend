'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');
const userRepo = require('../repositories/userRepository');
const resetRepo = require('../repositories/passwordResetRepository');
const mail = require('./mailService');

const MAX_ATTEMPTS = 5;
const MAX_REQUESTS_PER_HOUR = 5;

const hashCode = (userId, code) =>
  crypto.createHmac('sha256', config.auth.jwtSecret).update(`password-reset:${userId}:${code}`).digest('hex');

const TOKEN_SECRET = `${config.auth.jwtSecret}:password-reset`;

const invalidCode = () =>
  new ApiError(400, 'INVALID_RESET_CODE', 'The code is incorrect or has expired. Request a new one.');

async function requestReset({ email }) {
  mail.assertAvailable();
  const user = await userRepo.findCredentialsByEmail(email);
  if (!user) throw new ApiError(404, 'EMAIL_NOT_FOUND', 'No account was found with this email');

  const recent = await resetRepo.recentRequests(user.id);
  if (recent.lastHour >= MAX_REQUESTS_PER_HOUR) {
    throw new ApiError(429, 'TOO_MANY_REQUESTS', 'Too many codes requested. Please try again in an hour.');
  }
  if (recent.lastMinute > 0) {
    throw new ApiError(429, 'TOO_MANY_REQUESTS', 'A code was just sent. Please wait a minute before requesting another.');
  }

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const resetId = await resetRepo.create(user.id, hashCode(user.id, code));
  try {
    await mail.sendPasswordResetCode(user.email, code);
  } catch (err) {
    await resetRepo.remove(resetId);
    throw err;
  }
}

async function verifyCode({ email, code }) {
  const user = await userRepo.findCredentialsByEmail(email);
  const reset = user && (await resetRepo.findActive(user.id));
  if (!reset || !(await resetRepo.useAttempt(reset.id, MAX_ATTEMPTS))) throw invalidCode();

  const matches = crypto.timingSafeEqual(Buffer.from(hashCode(user.id, code)), Buffer.from(reset.code_hash));
  if (!matches) throw invalidCode();

  return jwt.sign({ resetId: reset.id, userId: user.id }, TOKEN_SECRET, { expiresIn: '10m', algorithm: 'HS256' });
}

async function resetPassword({ resetToken, newPassword }) {
  const expired = () =>
    new ApiError(400, 'INVALID_RESET_TOKEN', 'This password reset has expired. Please start again.');
  let payload;
  try {
    payload = jwt.verify(resetToken, TOKEN_SECRET, { algorithms: ['HS256'] });
  } catch (_) {
    throw expired();
  }

  const passwordHash = await bcrypt.hash(newPassword, config.auth.saltRounds);
  if (!(await resetRepo.consume(payload.resetId, payload.userId, passwordHash))) throw expired();
}

module.exports = { requestReset, verifyCode, resetPassword };
