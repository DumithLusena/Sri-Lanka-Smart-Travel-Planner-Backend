"use strict";

const { query } = require("../config/database");
const { toIso } = require("../utils/dates");

function parseJson(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "object") return value;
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
    "SELECT * FROM itineraries WHERE trip_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1",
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

async function nextPosition(conn, itineraryId, dayNumber) {
  const [{ next }] = await query(
    `SELECT COALESCE(MAX(position) + 1, 0) AS next FROM itinerary_activities
     WHERE itinerary_id = ? AND day_number = ? AND deleted_at IS NULL`,
    [itineraryId, dayNumber],
    conn,
  );
  return Number(next);
}

async function insertActivity(conn, itineraryId, a) {
  await query(
    `INSERT INTO itinerary_activities
       (id, itinerary_id, day_number, position, title, description, start_time, end_time,
        location_name, destination_id, estimated_cost, activity_type, is_completed)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      a.id,
      itineraryId,
      a.dayNumber,
      a.position,
      a.title,
      a.description ?? null,
      a.startTime ?? null,
      a.endTime ?? null,
      a.locationName ?? null,
      a.destinationId ?? null,
      a.estimatedCost ?? 0,
      a.activityType ?? "activity",
      a.isCompleted ? 1 : 0,
    ],
    conn,
  );
}

const ACTIVITY_UPDATABLE = {
  dayNumber: "day_number",
  position: "position",
  title: "title",
  description: "description",
  startTime: "start_time",
  endTime: "end_time",
  locationName: "location_name",
  destinationId: "destination_id",
  estimatedCost: "estimated_cost",
  activityType: "activity_type",
  isCompleted: "is_completed",
};

async function updateActivity(conn, id, fields) {
  const sets = ["version = version + 1"];
  const params = [];
  for (const [key, column] of Object.entries(ACTIVITY_UPDATABLE)) {
    if (fields[key] !== undefined) {
      sets.push(`${column} = ?`);
      params.push(key === "isCompleted" ? (fields[key] ? 1 : 0) : fields[key]);
    }
  }
  params.push(id);
  await query(
    `UPDATE itinerary_activities SET ${sets.join(", ")} WHERE id = ?`,
    params,
    conn,
  );
}

async function softDeleteActivity(conn, id) {
  await query(
    "UPDATE itinerary_activities SET deleted_at = CURRENT_TIMESTAMP(3), version = version + 1 WHERE id = ?",
    [id],
    conn,
  );
}

async function itinerariesChangedSince(userId, since) {
  const sql = `SELECT i.* FROM itineraries i JOIN trips t ON t.id = i.trip_id WHERE t.user_id = ?`;
  return since
    ? query(`${sql} AND i.updated_at >= ?`, [userId, since])
    : query(`${sql} AND i.deleted_at IS NULL`, [userId]);
}

async function activitiesChangedSince(userId, since) {
  const sql = `SELECT a.* FROM itinerary_activities a
               JOIN itineraries i ON i.id = a.itinerary_id
               JOIN trips t ON t.id = i.trip_id WHERE t.user_id = ?`;
  return since
    ? query(`${sql} AND a.updated_at >= ?`, [userId, since])
    : query(`${sql} AND a.deleted_at IS NULL`, [userId]);
}

function toActivity(row) {
  if (!row) return null;
  return {
    id: row.id,
    itineraryId: row.itinerary_id,
    dayNumber: row.day_number,
    position: row.position,
    title: row.title,
    description: row.description,
    startTime: row.start_time ? String(row.start_time).slice(0, 5) : null,
    endTime: row.end_time ? String(row.end_time).slice(0, 5) : null,
    locationName: row.location_name,
    destinationId: row.destination_id,
    estimatedCost: Number(row.estimated_cost),
    activityType: row.activity_type,
    isCompleted: Boolean(row.is_completed),
    version: row.version,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    deletedAt: toIso(row.deleted_at),
  };
}

const ITINERARY_WITH_OWNER = `
  SELECT i.*, t.user_id, t.deleted_at AS trip_deleted_at
  FROM itineraries i JOIN trips t ON t.id = i.trip_id`;

async function findRaw(id, conn) {
  const rows = await query(
    `${ITINERARY_WITH_OWNER} WHERE i.id = ?`,
    [id],
    conn,
  );
  return rows[0] || null;
}

async function findActiveByTrip(tripId, conn) {
  const rows = await query(
    "SELECT * FROM itineraries WHERE trip_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1",
    [tripId],
    conn,
  );
  return rows[0] || null;
}

async function insert(conn, tripId, it) {
  await query(
    `INSERT INTO itineraries (id, trip_id, title, summary, source, ai_model, disclaimer, generation_params)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      it.id,
      tripId,
      it.title,
      it.summary ?? null,
      it.source,
      it.aiModel ?? null,
      it.disclaimer ?? null,
      it.generationParams ? JSON.stringify(it.generationParams) : null,
    ],
    conn,
  );
}

async function update(conn, id, fields) {
  const sets = ["version = version + 1"];
  const params = [];
  if (fields.title !== undefined) {
    sets.push("title = ?");
    params.push(fields.title);
  }
  if (fields.summary !== undefined) {
    sets.push("summary = ?");
    params.push(fields.summary);
  }
  params.push(id);
  await query(
    `UPDATE itineraries SET ${sets.join(", ")} WHERE id = ?`,
    params,
    conn,
  );
}

async function softDelete(conn, id) {
  await query(
    `UPDATE itinerary_activities SET deleted_at = CURRENT_TIMESTAMP(3), version = version + 1
     WHERE itinerary_id = ? AND deleted_at IS NULL`,
    [id],
    conn,
  );
  await query(
    "UPDATE itineraries SET deleted_at = CURRENT_TIMESTAMP(3), version = version + 1 WHERE id = ? AND deleted_at IS NULL",
    [id],
    conn,
  );
}

const ACTIVITY_WITH_OWNER = `
  SELECT a.*, i.trip_id, i.deleted_at AS itinerary_deleted_at, t.user_id
  FROM itinerary_activities a
  JOIN itineraries i ON i.id = a.itinerary_id
  JOIN trips t ON t.id = i.trip_id`;

async function findActivityRaw(id, conn) {
  const rows = await query(`${ACTIVITY_WITH_OWNER} WHERE a.id = ?`, [id], conn);
  return rows[0] || null;
}

module.exports = {
  toItinerary,
  findActiveByTrip,
  listActivities,
  nextPosition,
  insertActivity,
  updateActivity,
  softDeleteActivity,
  itinerariesChangedSince,
  activitiesChangedSince,
  toActivity,
  findRaw,
  insert,
  update,
  softDelete,
  findActivityRaw,
};
