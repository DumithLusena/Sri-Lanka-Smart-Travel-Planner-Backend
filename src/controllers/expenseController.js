'use strict';

const expenseService = require('../services/expenseService');
const { ok, created, noContent } = require('../utils/response');

module.exports = {
  list: async (req, res) => ok(res, await expenseService.list(req.user.id, req.valid.params.tripId)),
  summary: async (req, res) => ok(res, await expenseService.summary(req.user.id, req.valid.params.tripId)),
  create: async (req, res) => {
    const result = await expenseService.create(req.user.id, req.valid.params.tripId, req.valid.body);
    return result.created ? created(res, result.expense) : ok(res, result.expense);
  },
  get: async (req, res) => ok(res, await expenseService.get(req.user.id, req.valid.params.expenseId)),
  update: async (req, res) => ok(res, await expenseService.update(req.user.id, req.valid.params.expenseId, req.valid.body)),
  remove: async (req, res) => {
    const version = req.query.version ? Number(req.query.version) : undefined;
    await expenseService.remove(req.user.id, req.valid.params.expenseId, { expectedVersion: version });
    return noContent(res);
  },
};
