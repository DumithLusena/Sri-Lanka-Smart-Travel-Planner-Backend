'use strict';

const authService = require('../services/authService');
const { ok, created } = require('../utils/response');

module.exports = {
  register: async (req, res) => created(res, await authService.register(req.valid.body, req.file)),
  login: async (req, res) => ok(res, await authService.login(req.valid.body)),
  me: async (req, res) => ok(res, await authService.me(req.user.id)),
};
