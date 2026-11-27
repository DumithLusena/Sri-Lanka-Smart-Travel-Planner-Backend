'use strict';

const itineraryService = require('../services/itineraryService');
const { ok, created, noContent } = require('../utils/response');
const ApiError = require('../utils/ApiError');

const versionFrom = (req) => (req.query.version ? Number(req.query.version) : undefined);

module.exports = {
  getForTrip: async (req, res) => {
    const itinerary = await itineraryService.getForTrip(req.user.id, req.valid.params.tripId);
    if (!itinerary) throw ApiError.notFound('Itinerary');
    return ok(res, itinerary);
  },
  saveToTrip: async (req, res) => {
    const result = await itineraryService.saveToTrip(req.user.id, req.valid.params.tripId, req.valid.body);
    return result.created ? created(res, result.itinerary) : ok(res, result.itinerary);
  },
  get: async (req, res) => ok(res, await itineraryService.get(req.user.id, req.valid.params.itineraryId)),
  update: async (req, res) => ok(res, await itineraryService.update(req.user.id, req.valid.params.itineraryId, req.valid.body)),
  remove: async (req, res) => {
    await itineraryService.remove(req.user.id, req.valid.params.itineraryId, { expectedVersion: versionFrom(req) });
    return noContent(res);
  },
  addActivity: async (req, res) => {
    const result = await itineraryService.addActivity(req.user.id, req.valid.params.itineraryId, req.valid.body);
    return result.created ? created(res, result.activity) : ok(res, result.activity);
  },
  reorder: async (req, res) => ok(
    res,
    await itineraryService.reorder(req.user.id, req.valid.params.itineraryId, req.valid.body.items),
  ),
  updateActivity: async (req, res) => ok(
    res,
    await itineraryService.updateActivity(req.user.id, req.valid.params.activityId, req.valid.body),
  ),
  removeActivity: async (req, res) => {
    await itineraryService.removeActivity(req.user.id, req.valid.params.activityId, { expectedVersion: versionFrom(req) });
    return noContent(res);
  },
};
