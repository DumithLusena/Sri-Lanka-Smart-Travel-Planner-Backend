'use strict';

const { query } = require('../config/database');
const { toIso } = require('../utils/dates');

function parseJson(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch (_) {
    return null;
  }
}

function toItinerary(row) {
  if (!row) return null;
  return {
    id: row.id,
    tripId: row.trip_id,
    title: row.title,
    summary: row.summary,
    source: row.source,
    aiModel: row.ai_model,
    disclaimer: row.disclaimer,
    generationParams: parseJson(row.generation_params),
    version: row.version,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    deletedAt: toIso(row.deleted_at),
  };
}

async function findActiveByTrip(tripId, conn) {
  const rows = await query(
    'SELECT * FROM itineraries WHERE trip_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1',
    [tripId],
    conn,
  );
  return rows[0] || null;
}

async function listActivities(itineraryId, conn) {
  return query(
    `SELECT * FROM itinerary_activities
     WHERE itinerary_id = ? AND deleted_at IS NULL
     ORDER BY day_number ASC, position ASC, start_time ASC, created_at ASC`,
    [itineraryId],
    conn,
  );
}

module.exports = {
  toItinerary,
  findActiveByTrip,
  listActivities,
};
