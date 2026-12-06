'use strict';

const aiPlannerService = require('../services/aiPlannerService');
const savedService = require('../services/savedService');
const syncService = require('../services/syncService');
const { ok, created } = require('../utils/response');

const ai = {
  status: async (_req, res) => ok(res, aiPlannerService.status()),
  generate: async (req, res) => ok(res, await aiPlannerService.generate(req.valid.body)),
};

const saved = {
  list: async (req, res) => ok(res, await savedService.list(req.user.id)),
  save: async (req, res) => {
    const result = await savedService.save(req.user.id, req.valid.params.destinationId);
    return result.created ? created(res, result) : ok(res, result);
  },
  unsave: async (req, res) => ok(res, await savedService.unsave(req.user.id, req.valid.params.destinationId)),
};

const sync = {
  push: async (req, res) => ok(res, await syncService.push(req.user.id, req.valid.body.operations)),
  pull: async (req, res) => ok(res, await syncService.pull(req.user.id, req.valid.query.since)),
};

module.exports = { ai, saved, sync };
