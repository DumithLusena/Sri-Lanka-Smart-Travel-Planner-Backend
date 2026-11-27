'use strict';

const { query } = require('../config/database');
const { toIso } = require('../utils/dates');

const SELECT = `
  SELECT d.id, d.name, d.slug, d.province, d.district, d.short_description, d.description,
         d.highlights, d.best_time_to_visit, d.recommended_duration_days, d.avg_daily_cost_lkr,
         d.latitude, d.longitude, d.image_url, d.image_attribution, d.rating, d.is_featured,
         d.popularity_score, d.travel_tips, d.updated_at,
         c.id AS category_id, c.name AS category_name, c.slug AS category_slug, c.icon AS category_icon
  FROM destinations d
  JOIN destination_categories c ON c.id = d.category_id`;

function parseJsonArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }
  return [];
}

function toDestination(row, savedIds) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    province: row.province,
    district: row.district,
    shortDescription: row.short_description,
    description: row.description,
    highlights: parseJsonArray(row.highlights),
    bestTimeToVisit: row.best_time_to_visit,
    recommendedDurationDays: row.recommended_duration_days,
    avgDailyCostLkr: Number(row.avg_daily_cost_lkr),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    imageUrl: row.image_url,
    imageAttribution: row.image_attribution,
    rating: Number(row.rating),
    isFeatured: Boolean(row.is_featured),
    popularityScore: row.popularity_score,
    travelTips: row.travel_tips,
    category: {
      id: row.category_id,
      name: row.category_name,
      slug: row.category_slug,
      icon: row.category_icon,
    },
    isSaved: savedIds ? savedIds.has(row.id) : false,
    updatedAt: toIso(row.updated_at),
  };
}

const ORDER_BY = {
  popular: 'd.popularity_score DESC, d.name ASC',
  rating: 'd.rating DESC, d.popularity_score DESC',
  name: 'd.name ASC',
};

function buildFilters({ search, category, province, featured }) {
  const where = [];
  const params = [];
  if (search) {
    const like = `%${search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where.push('(d.name LIKE ? OR d.short_description LIKE ? OR d.province LIKE ? OR d.district LIKE ? OR c.name LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (category) {
    if (/^\d+$/.test(category)) {
      where.push('c.id = ?');
      params.push(Number(category));
    } else {
      where.push('c.slug = ?');
      params.push(category);
    }
  }
  if (province) {
    where.push('d.province = ?');
    params.push(province);
  }
  if (featured !== undefined) {
    where.push('d.is_featured = ?');
    params.push(featured ? 1 : 0);
  }
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

async function list(filters, savedIds) {
  const { clause, params } = buildFilters(filters);
  const orderBy = ORDER_BY[filters.sort] || ORDER_BY.popular;
  const limit = Number(filters.limit);
  const offset = (Number(filters.page) - 1) * limit;
  const rows = await query(
    `${SELECT} ${clause} ORDER BY ${orderBy} LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  const [{ total }] = await query(
    `SELECT COUNT(*) AS total FROM destinations d JOIN destination_categories c ON c.id = d.category_id ${clause}`,
    params,
  );
  return { items: rows.map((r) => toDestination(r, savedIds)), total: Number(total) };
}

async function findByIdOrSlug(idOrSlug) {
  const isId = /^\d+$/.test(idOrSlug);
  const rows = await query(`${SELECT} WHERE ${isId ? 'd.id' : 'd.slug'} = ?`, [isId ? Number(idOrSlug) : idOrSlug]);
  return rows[0] || null;
}

async function findByIds(ids) {
  if (!ids.length) return [];
  const placeholders = ids.map(() => '?').join(',');
  return query(`${SELECT} WHERE d.id IN (${placeholders})`, ids);
}

async function existingIds(ids, conn) {
  if (!ids.length) return new Set();
  const placeholders = ids.map(() => '?').join(',');
  const rows = await query(`SELECT id FROM destinations WHERE id IN (${placeholders})`, ids, conn);
  return new Set(rows.map((r) => r.id));
}

async function findPlanningCandidates({ ids = [], region, categorySlugs = [], limit = 12 }) {
  const scoreParts = [];
  const params = [];
  if (ids.length) {
    scoreParts.push(`(d.id IN (${ids.map(() => '?').join(',')})) * 100`);
    params.push(...ids);
  }
  if (region) {
    const like = `%${region.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    scoreParts.push('(d.province LIKE ? OR d.district LIKE ? OR d.name LIKE ?) * 40');
    params.push(like, like, like);
  }
  if (categorySlugs.length) {
    scoreParts.push(`(c.slug IN (${categorySlugs.map(() => '?').join(',')})) * 20`);
    params.push(...categorySlugs);
  }
  const score = scoreParts.length ? scoreParts.join(' + ') : '0';
  const rows = await query(
    `${SELECT} ORDER BY (${score}) DESC, d.popularity_score DESC LIMIT ${Number(limit)}`,
    params,
  );
  return rows.map((r) => toDestination(r));
}

async function listCategories() {
  return query(
    `SELECT c.id, c.name, c.slug, c.icon, c.description, c.sort_order, COUNT(d.id) AS destination_count
     FROM destination_categories c
     LEFT JOIN destinations d ON d.category_id = c.id
     GROUP BY c.id
     ORDER BY c.sort_order, c.name`,
  );
}

async function allNames() {
  return query('SELECT id, name, slug FROM destinations');
}

module.exports = {
  toDestination,
  list,
  findByIdOrSlug,
  findByIds,
  existingIds,
  findPlanningCandidates,
  listCategories,
  allNames,
};
