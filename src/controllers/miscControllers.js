'use strict';

const aiPlannerService = require('../services/aiPlannerService');
const { ok, created } = require('../utils/response');

const ai = {
  status: async (_req, res) => ok(res, aiPlannerService.status()),
  generate: async (req, res) => ok(res, await aiPlannerService.generate(req.valid.body)),
};

module.exports = { ai };
