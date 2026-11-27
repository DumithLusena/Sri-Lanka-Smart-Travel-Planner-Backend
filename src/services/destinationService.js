'use strict';

const ApiError = require('../utils/ApiError');
const repo = require('../repositories/destinationRepository');
const savedRepo = require('../repositories/savedRepository');

async function savedIdsFor(userId) {
  return userId ? savedRepo.ids(userId) : new Set();
}

async function list(filters, userId) {
  const savedIds = await savedIdsFor(userId);
  const { items, total } = await repo.list(filters, savedIds);
  return {
    items,
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };
}

async function featured(userId, limit = 10) {
  const { items } = await repo.list({ featured: true, sort: 'popular', page: 1, limit }, await savedIdsFor(userId));
  return items;
}

async function popular(userId, limit = 10) {
  const { items } = await repo.list({ sort: 'popular', page: 1, limit }, await savedIdsFor(userId));
  return items;
}

async function get(idOrSlug, userId) {
  const row = await repo.findByIdOrSlug(idOrSlug);
  if (!row) throw ApiError.notFound('Destination');
  return repo.toDestination(row, await savedIdsFor(userId));
}

async function categories() {
  const rows = await repo.listCategories();
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    icon: r.icon,
    description: r.description,
    sortOrder: r.sort_order,
    destinationCount: Number(r.destination_count),
  }));
}

module.exports = { list, featured, popular, get, categories };
