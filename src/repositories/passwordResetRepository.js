'use strict';

const { query, withTransaction } = require('../config/database');
const userRepo = require('./userRepository');

async function recentRequests(userId) {
  const rows = await query(
    `SELECT COUNT(*) AS lastHour,
            COALESCE(SUM(created_at > UTC_TIMESTAMP(3) - INTERVAL 60 SECOND), 0) AS lastMinute
       FROM password_resets
      WHERE user_id = ? AND created_at > UTC_TIMESTAMP(3) - INTERVAL 1 HOUR`,
    [userId],
  );
  return { lastHour: Number(rows[0].lastHour), lastMinute: Number(rows[0].lastMinute) };
}

async function create(userId, codeHash) {
  await query(
    'DELETE FROM password_resets WHERE user_id = ? AND created_at <= UTC_TIMESTAMP(3) - INTERVAL 1 HOUR',
    [userId],
  );
  const result = await query(
    'INSERT INTO password_resets (user_id, code_hash, created_at) VALUES (?, ?, UTC_TIMESTAMP(3))',
    [userId, codeHash],
  );
  return result.insertId;
}

async function findActive(userId) {
  const rows = await query(
    `SELECT id, code_hash FROM password_resets
      WHERE user_id = ? AND created_at > UTC_TIMESTAMP(3) - INTERVAL 3 MINUTE
      ORDER BY id DESC LIMIT 1`,
    [userId],
  );
  return rows[0] || null;
}

async function useAttempt(id, maxAttempts) {
  const result = await query(
    'UPDATE password_resets SET attempts = attempts + 1 WHERE id = ? AND attempts < ?',
    [id, maxAttempts],
  );
  return result.affectedRows === 1;
}

async function remove(id) {
  await query('DELETE FROM password_resets WHERE id = ?', [id]);
}

async function consume(id, userId, passwordHash) {
  return withTransaction(async (conn) => {
    const result = await query('DELETE FROM password_resets WHERE id = ?', [id], conn);
    if (result.affectedRows !== 1) return false;
    await userRepo.updatePassword(userId, passwordHash, conn);
    await query('DELETE FROM password_resets WHERE user_id = ?', [userId], conn);
    return true;
  });
}

module.exports = { recentRequests, create, findActive, useAttempt, remove, consume };
