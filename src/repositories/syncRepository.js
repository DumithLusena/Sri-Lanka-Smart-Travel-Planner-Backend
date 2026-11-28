'use strict';

const { query } = require('../config/database');

async function findOperation(opId) {
  const rows = await query('SELECT * FROM sync_operations WHERE op_id = ?', [opId]);
  return rows[0] || null;
}

async function recordOperation({ opId, userId, entity, entityId, action, status, result }) {
  await query(
    `INSERT IGNORE INTO sync_operations (op_id, user_id, entity_type, entity_id, action, status, result)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [opId, userId, entity, String(entityId), action, status, JSON.stringify(result)],
  );
}

async function serverTime() {
  const [{ now }] = await query('SELECT DATE_FORMAT(UTC_TIMESTAMP(3), \'%Y-%m-%d %H:%i:%s.%f\') AS now');
  return now.slice(0, 23);
}

module.exports = { findOperation, recordOperation, serverTime };
