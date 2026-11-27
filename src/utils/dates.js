'use strict';

function todayIso(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

function daysBetweenInclusive(start, end) {
  const ms = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`);
  return Math.floor(ms / 86400000) + 1;
}

function addDays(isoDate, n) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function tripStatus(startDate, endDate, today = todayIso()) {
  if (today < startDate) return 'upcoming';
  if (today > endDate) return 'completed';
  return 'ongoing';
}

function toIso(mysqlDateTime) {
  if (!mysqlDateTime) return null;
  return `${String(mysqlDateTime).replace(' ', 'T')}Z`;
}

function toMysqlDateTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().replace('T', ' ').replace('Z', '');
}

module.exports = { todayIso, daysBetweenInclusive, addDays, tripStatus, toIso, toMysqlDateTime };
