'use strict';

const tripService = require('../services/tripService');
const { ok, created, noContent } = require('../utils/response');

module.exports = {
  list: async (req, res) => ok(res, await tripService.list(req.user.id, req.valid.query)),
  get: async (req, res) => ok(res, await tripService.get(req.user.id, req.valid.params.tripId)),
  create: async (req, res) => {
    const { trip, created: isNew } = await tripService.create(req.user.id, req.valid.body);
    return isNew ? created(res, trip) : ok(res, trip);
  },
  update: async (req, res) => ok(res, await tripService.update(req.user.id, req.valid.params.tripId, req.valid.body)),
  updateBudget: async (req, res) => ok(res, await tripService.update(req.user.id, req.valid.params.tripId, req.valid.body)),
  remove: async (req, res) => {
    const version = req.query.version ? Number(req.query.version) : undefined;
    await tripService.remove(req.user.id, req.valid.params.tripId, { expectedVersion: version });
    return noContent(res);
  },
  setDestinations: async (req, res) => ok(
    res,
    await tripService.setDestinations(req.user.id, req.valid.params.tripId, req.valid.body.destinationIds),
  ),
  addDestination: async (req, res) => ok(
    res,
    await tripService.addDestination(req.user.id, req.valid.params.tripId, req.valid.body.destinationId),
  ),
  removeDestination: async (req, res) => ok(
    res,
    await tripService.removeDestination(req.user.id, req.valid.params.tripId, req.valid.params.destinationId),
  ),
};
