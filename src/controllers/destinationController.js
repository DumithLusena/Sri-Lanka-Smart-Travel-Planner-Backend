'use strict';

const destinationService = require('../services/destinationService');
const { ok } = require('../utils/response');

const userId = (req) => (req.user ? req.user.id : null);

module.exports = {
  list: async (req, res) => {
    const { items, meta } = await destinationService.list(req.valid.query, userId(req));
    return ok(res, items, meta);
  },
  featured: async (req, res) => ok(res, await destinationService.featured(userId(req))),
  popular: async (req, res) => ok(res, await destinationService.popular(userId(req))),
  get: async (req, res) => ok(res, await destinationService.get(req.valid.params.idOrSlug, userId(req))),
  categories: async (_req, res) => ok(res, await destinationService.categories()),
};
