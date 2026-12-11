"use strict";

const { query } = require("../config/database");
const { toIso } = require("../utils/dates");

const PUBLIC_COLUMNS = `id, full_name, email, phone, country, bio, avatar_url,
  preferred_currency, created_at, updated_at`;

function toUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    country: row.country,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    preferredCurrency: row.preferred_currency,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

async function findById(id) {
  const rows = await query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ?`, [
    id,
  ]);
  return toUser(rows[0]);
}

async function findCredentialsByEmail(email) {
  const rows = await query(
    "SELECT id, email, password_hash FROM users WHERE email = ?",
    [email],
  );
  return rows[0] || null;
}

async function findCredentialsById(id) {
  const rows = await query(
    "SELECT id, email, password_hash FROM users WHERE id = ?",
    [id],
  );
  return rows[0] || null;
}

async function emailExists(email) {
  const rows = await query("SELECT 1 FROM users WHERE email = ? LIMIT 1", [
    email,
  ]);
  return rows.length > 0;
}

async function create({ fullName, email, phone, passwordHash }) {
  const result = await query(
    "INSERT INTO users (full_name, email, phone, password_hash) VALUES (?, ?, ?, ?)",
    [fullName, email, phone, passwordHash],
  );
  return findById(result.insertId);
}

const UPDATABLE = {
  fullName: "full_name",
  phone: "phone",
  country: "country",
  bio: "bio",
  avatarUrl: "avatar_url",
  preferredCurrency: "preferred_currency",
};

async function update(id, fields) {
  const sets = [];
  const params = [];
  for (const [key, column] of Object.entries(UPDATABLE)) {
    if (fields[key] !== undefined) {
      sets.push(`${column} = ?`);
      params.push(fields[key]);
    }
  }
  if (sets.length) {
    params.push(id);
    await query(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`, params);
  }
  return findById(id);
}

async function updatePassword(id, passwordHash, conn) {
  await query(
    "UPDATE users SET password_hash = ? WHERE id = ?",
    [passwordHash, id],
    conn,
  );
}

async function remove(id) {
  await query("DELETE FROM users WHERE id = ?", [id]);
}

async function removeAccount(id) {
  await query("DELETE FROM users WHERE id = ?", [id]);
}

module.exports = {
  findById,
  findCredentialsByEmail,
  findCredentialsById,
  emailExists,
  create,
  update,
  updatePassword,
  delete: remove,
  deleteAccount: removeAccount,
};
