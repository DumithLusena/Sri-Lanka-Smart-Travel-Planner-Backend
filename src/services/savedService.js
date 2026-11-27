'use strict';

const ApiError = require('../utils/ApiError');
const savedRepo = require('../repositories/savedRepository');
const destinationRepo = require('../repositories/destinationRepository');
const { toIso } = require('../utils/dates');

async function list(userId) {
  const saved = await savedRepo.listDestinationIdsOrdered(userId);
  if (!saved.length) return [];
  const rows = await destinationRepo.findByIds(saved.map((s) => s.destinationId));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const allIds = new Set(saved.map((s) => s.destinationId));
  return saved
    .filter((s) => byId.has(s.destinationId))
    .map((s) => ({
      ...destinationRepo.toDestination(byId.get(s.destinationId), allIds),
      savedAt: toIso(s.savedAt),
    }));
}

async function save(userId, destinationId) {
  const exists = await destinationRepo.existingIds([destinationId]);
  if (!exists.has(destinationId)) throw ApiError.notFound('Destination');
  const created = await savedRepo.add(userId, destinationId);
  return { destinationId, saved: true, created };
}

async function unsave(userId, destinationId) {
  const removed = await savedRepo.remove(userId, destinationId);
  return { destinationId, saved: false, removed };
}

async function ids(userId) {
  return [...(await savedRepo.ids(userId))];
}

module.exports = { list, save, unsave, ids };
