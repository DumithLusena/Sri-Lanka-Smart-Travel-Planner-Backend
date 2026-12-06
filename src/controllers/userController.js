'use strict';

const authService = require('../services/authService');
const avatarService = require('../services/avatarService');
const { ok, noContent } = require('../utils/response');

module.exports = {
  getProfile: async (req, res) => ok(res, await authService.me(req.user.id)),
  deleteAccount: async (req, res) => {
    await authService.deleteAccount(req.user.id);
    return noContent(res);
  },
  updateProfile: async (req, res) => ok(res, await authService.updateProfile(req.user.id, req.valid.body)),
  uploadAvatar: async (req, res) => ok(res, await avatarService.setAvatar(req.user.id, req.file)),
  deleteAvatar: async (req, res) => ok(res, await avatarService.removeAvatar(req.user.id)),
  changePassword: async (req, res) => {
    await authService.changePassword(req.user.id, req.valid.body);
    return ok(res, { message: 'Password updated' });
  },
};