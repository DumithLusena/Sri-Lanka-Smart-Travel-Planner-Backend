'use strict';

const authService = require('../services/authService');
const { ok } = require('../utils/response');

module.exports = {
  getProfile: async (req, res) => ok(res, await authService.me(req.user.id)),
  updateProfile: async (req, res) => ok(res, await authService.updateProfile(req.user.id, req.valid.body)),
  changePassword: async (req, res) => {
    await authService.changePassword(req.user.id, req.valid.body);
    return ok(res, { message: 'Password updated' });
  },
};
