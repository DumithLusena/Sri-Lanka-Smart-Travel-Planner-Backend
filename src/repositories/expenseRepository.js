'use strict';

const { query } = require('../config/database');
const { toIso } = require('../utils/dates');

function toExpense(row) {
  if (!row) return null;
  return {
    id: row.id,
    tripId: row.trip_id,
    category: row.category,
    title: row.title,
    amount: Number(row.amount),
    expenseDate: row.expense_date,
    notes: row.notes,
    version: row.version,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    deletedAt: toIso(row.deleted_at),
  };
}

async function findRaw(id, conn) {
  const rows = await query(
    `SELECT e.*, t.user_id, t.deleted_at AS trip_deleted_at
     FROM expenses e JOIN trips t ON t.id = e.trip_id WHERE e.id = ?`,
    [id],
    conn,
  );
  return rows[0] || null;
}

async function listByTrip(tripId) {
  return query(
    `SELECT * FROM expenses WHERE trip_id = ? AND deleted_at IS NULL
     ORDER BY expense_date DESC, created_at DESC`,
    [tripId],
  );
}

async function totalsByCategory(tripId) {
  return query(
    `SELECT category, SUM(amount) AS total, COUNT(*) AS count
     FROM expenses WHERE trip_id = ? AND deleted_at IS NULL GROUP BY category`,
    [tripId],
  );
}

async function totalsByDate(tripId) {
  return query(
    `SELECT expense_date, SUM(amount) AS total
     FROM expenses WHERE trip_id = ? AND deleted_at IS NULL
     GROUP BY expense_date ORDER BY expense_date ASC`,
    [tripId],
  );
}

async function insert(conn, tripId, e) {
  await query(
    `INSERT INTO expenses (id, trip_id, category, title, amount, expense_date, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [e.id, tripId, e.category, e.title, e.amount, e.expenseDate, e.notes ?? null],
    conn,
  );
}

const UPDATABLE = {
  category: 'category',
  title: 'title',
  amount: 'amount',
  expenseDate: 'expense_date',
  notes: 'notes',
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
  await query(`UPDATE expenses SET ${sets.join(', ')} WHERE id = ?`, params, conn);
}

async function softDelete(conn, id) {
  await query(
    'UPDATE expenses SET deleted_at = CURRENT_TIMESTAMP(3), version = version + 1 WHERE id = ?',
    [id],
    conn,
  );
}

async function changedSince(userId, since) {
  const sql = 'SELECT e.* FROM expenses e JOIN trips t ON t.id = e.trip_id WHERE t.user_id = ?';
  return since
    ? query(`${sql} AND e.updated_at >= ?`, [userId, since])
    : query(`${sql} AND e.deleted_at IS NULL`, [userId]);
}

module.exports = {
  toExpense,
  findRaw,
  listByTrip,
  totalsByCategory,
  totalsByDate,
  insert,
  update,
  softDelete,
  changedSince,
};
