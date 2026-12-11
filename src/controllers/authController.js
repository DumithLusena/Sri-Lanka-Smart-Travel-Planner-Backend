'use strict';

const authService = require('../services/authService');
const passwordResetService = require('../services/passwordResetService');
const { ok, created } = require('../utils/response');

module.exports = {
  register: async (req, res) => created(res, await authService.register(req.valid.body, req.file)),
  login: async (req, res) => ok(res, await authService.login(req.valid.body)),
  forgotPassword: async (req, res) => {
    await passwordResetService.requestReset(req.valid.body);
    return ok(res, { message: 'A reset code has been sent to your email.' });
  },
  verifyResetCode: async (req, res) =>
    ok(res, { resetToken: await passwordResetService.verifyCode(req.valid.body) }),
  resetPassword: async (req, res) => {
    await passwordResetService.resetPassword(req.valid.body);
    return ok(res, { message: 'Password updated' });
  },
  me: async (req, res) => ok(res, await authService.me(req.user.id)),
};
