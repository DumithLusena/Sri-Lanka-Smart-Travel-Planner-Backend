'use strict';

const { query } = require('../config/database');
const { toIso, tripStatus, daysBetweenInclusive } = require('../utils/dates');

const SELECT = `
  SELECT t.*,
    COALESCE((SELECT SUM(e.amount) FROM expenses e
    WHERE e.trip_id = t.id AND e.deleted_at IS NULL), 0) AS total_spent
  FROM trips t`;

function toTrip(row, destinationIds = []) {
  if (!row) return null;
  const budget = Number(row.budget);
  const totalSpent = Number(row.total_spent || 0);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startLocation: row.start_location,
    startDate: row.start_date,
    endDate: row.end_date,
    durationDays: daysBetweenInclusive(row.start_date, row.end_date),
    status: tripStatus(row.start_date, row.end_date),
    travellers: row.travellers,
    budget,
    currency: row.currency,
    totalSpent,
    remainingBudget: Math.round((budget - totalSpent) * 100) / 100,
    destinationIds,
    version: row.version,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    deletedAt: toIso(row.deleted_at),
  };
}

async function findRaw(id, conn) {
  const rows = await query(`${SELECT} WHERE t.id = ?`, [id], conn);
  return rows[0] || null;
}

async function listByUser(userId) {
  return query(`${SELECT} WHERE t.user_id = ? AND t.deleted_at IS NULL ORDER BY t.start_date ASC, t.created_at ASC`, [userId]);
}

async function destinationIdsFor(tripIds, conn) {
  const map = new Map(tripIds.map((id) => [id, []]));
  if (!tripIds.length) return map;
  const rows = await query(
    `SELECT trip_id, destination_id FROM trip_destinations
     WHERE trip_id IN (${tripIds.map(() => '?').join(',')})
     ORDER BY visit_order ASC, added_at ASC`,
    tripIds,
    conn,
  );
  for (const row of rows) map.get(row.trip_id).push(row.destination_id);
  return map;
}

async function insert(conn, userId, t) {
  await query(
    `INSERT INTO trips (id, user_id, title, description, start_location, start_date, end_date,
                        travellers, budget, currency)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [t.id, userId, t.title, t.description ?? null, t.startLocation ?? null, t.startDate, t.endDate,
      t.travellers, t.budget, t.currency],
    conn,
  );
}

const UPDATABLE = {
  title: 'title',
  description: 'description',
  startLocation: 'start_location',
  startDate: 'start_date',
  endDate: 'end_date',
  travellers: 'travellers',
  budget: 'budget',
  currency: 'currency',
};

async function update(conn, id, fields) {
  const sets = ['version = version + 1'];
  const params = [];
  for (const [key, column] of Object.entries(UPDATABLE)) {
    if (fields[key] !== undefined) {
      sets.push(`${column} = ?`);
      params.push(fields[key]);
    }
  }
  params.push(id);
  await query(`UPDATE trips SET ${sets.join(', ')} WHERE id = ?`, params, conn);
}

async function bumpVersion(conn, id) {
  await query('UPDATE trips SET version = version + 1 WHERE id = ?', [id], conn);
}

async function replaceDestinations(conn, tripId, destinationIds) {
  await query('DELETE FROM trip_destinations WHERE trip_id = ?', [tripId], conn);
  for (let i = 0; i < destinationIds.length; i += 1) {
    await query(
      'INSERT INTO trip_destinations (trip_id, destination_id, visit_order) VALUES (?, ?, ?)',
      [tripId, destinationIds[i], i],
      conn,
    );
  }
}

async function addDestination(conn, tripId, destinationId) {
  const [{ nextOrder }] = await query(
    'SELECT COALESCE(MAX(visit_order) + 1, 0) AS nextOrder FROM trip_destinations WHERE trip_id = ?',
    [tripId],
    conn,
  );
  const result = await query(
    'INSERT IGNORE INTO trip_destinations (trip_id, destination_id, visit_order) VALUES (?, ?, ?)',
    [tripId, destinationId, nextOrder],
    conn,
  );
  return result.affectedRows > 0;
}

async function removeDestination(conn, tripId, destinationId) {
  const result = await query(
    'DELETE FROM trip_destinations WHERE trip_id = ? AND destination_id = ?',
    [tripId, destinationId],
    conn,
  );
  return result.affectedRows > 0;
}

async function softDeleteCascade(conn, id) {
  await query(
    `UPDATE itinerary_activities a JOIN itineraries i ON i.id = a.itinerary_id
     SET a.deleted_at = CURRENT_TIMESTAMP(3), a.version = a.version + 1
     WHERE i.trip_id = ? AND a.deleted_at IS NULL`,
    [id],
    conn,
  );
  await query(
    `UPDATE itineraries SET deleted_at = CURRENT_TIMESTAMP(3), version = version + 1
     WHERE trip_id = ? AND deleted_at IS NULL`,
    [id],
    conn,
  );
  await query(
    `UPDATE expenses SET deleted_at = CURRENT_TIMESTAMP(3), version = version + 1
     WHERE trip_id = ? AND deleted_at IS NULL`,
    [id],
    conn,
  );
  await query(
    'UPDATE trips SET deleted_at = CURRENT_TIMESTAMP(3), version = version + 1 WHERE id = ?',
    [id],
    conn,
  );
}

async function changedSince(userId, since) {
  if (!since) return listByUser(userId);
  return query(`${SELECT} WHERE t.user_id = ? AND t.updated_at >= ?`, [userId, since]);
}

module.exports = {
  toTrip,
  findRaw,
  listByUser,
  destinationIdsFor,
  insert,
  update,
  bumpVersion,
  replaceDestinations,
  addDestination,
  removeDestination,
  softDeleteCascade,
  changedSince,
};
