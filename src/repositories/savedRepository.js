'use strict';

const { query } = require('../config/database');

async function ids(userId) {
  const rows = await query('SELECT destination_id FROM saved_destinations WHERE user_id = ?', [userId]);
  return new Set(rows.map((r) => r.destination_id));
}

async function listDestinationIdsOrdered(userId) {
  const rows = await query(
    'SELECT destination_id, saved_at FROM saved_destinations WHERE user_id = ? ORDER BY saved_at DESC',
    [userId],
  );
  return rows.map((r) => ({ destinationId: r.destination_id, savedAt: r.saved_at }));
}

async function add(userId, destinationId) {
  const result = await query(
    'INSERT IGNORE INTO saved_destinations (user_id, destination_id) VALUES (?, ?)',
    [userId, destinationId],
  );
  return result.affectedRows > 0;
}

async function remove(userId, destinationId) {
  const result = await query(
    'DELETE FROM saved_destinations WHERE user_id = ? AND destination_id = ?',
    [userId, destinationId],
  );
  return result.affectedRows > 0;
}

module.exports = { ids, listDestinationIdsOrdered, add, remove };
