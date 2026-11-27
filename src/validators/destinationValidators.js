'use strict';

const { z } = require('./common');

const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  province: z.string().trim().max(60).optional(),
  featured: booleanString.optional(),
  sort: z.enum(['popular', 'rating', 'name']).default('popular'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const idOrSlugParam = z.object({
  idOrSlug: z.string().trim().min(1).max(120),
});

const destinationIdParam = z.object({
  destinationId: z.coerce.number().int().positive(),
});

module.exports = { listQuery, idOrSlugParam, destinationIdParam };
