'use strict';

const crypto = require('crypto');
const { withTransaction } = require('../config/database');
const ApiError = require('../utils/ApiError');
const repo = require('../repositories/itineraryRepository');
const destinationRepo = require('../repositories/destinationRepository');
const tripService = require('./tripService');
const { assertOwned, assertActive, assertVersion } = require('./ownership');

function groupByDay(activities) {
  const days = new Map();
  for (const a of activities) {
    if (!days.has(a.dayNumber)) days.set(a.dayNumber, []);
    days.get(a.dayNumber).push(a);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a - b)
    .map(([dayNumber, items]) => ({
      dayNumber,
      activities: items,
      estimatedCost: Math.round(items.reduce((s, x) => s + x.estimatedCost, 0) * 100) / 100,
    }));
}

async function present(itineraryRow, conn) {
  const activities = (await repo.listActivities(itineraryRow.id, conn)).map(repo.toActivity);
  return {
    ...repo.toItinerary(itineraryRow),
    activities,
    days: groupByDay(activities),
    totalEstimatedCost: Math.round(activities.reduce((s, a) => s + a.estimatedCost, 0) * 100) / 100,
  };
}

async function loadItinerary(userId, id, conn) {
  const raw = assertOwned(await repo.findRaw(id, conn), userId, 'Itinerary');
  return raw;
}

async function validDestinationIds(activities, conn) {
  const ids = [...new Set(activities.map((a) => a.destinationId).filter(Boolean))];
  const existing = await destinationRepo.existingIds(ids, conn);
  const missing = ids.filter((id) => !existing.has(id));
  if (missing.length) {
    throw ApiError.validation([{ field: 'activities.destinationId', message: `Unknown destination id(s): ${missing.join(', ')}` }]);
  }
}

function normalisePositions(activities) {
  const counters = new Map();
  return activities.map((a) => {
    const next = counters.get(a.dayNumber) ?? 0;
    const position = a.position ?? next;
    counters.set(a.dayNumber, Math.max(next, position + 1));
    return { ...a, id: a.id || crypto.randomUUID(), position };
  });
}

async function getForTrip(userId, tripId) {
  await tripService.requireActiveTrip(userId, tripId);
  const row = await repo.findActiveByTrip(tripId);
  return row ? present(row) : null;
}

async function get(userId, id) {
  const raw = await loadItinerary(userId, id);
  assertActive(raw, 'Itinerary', [raw.trip_deleted_at]);
  return present(raw);
}

async function saveToTrip(userId, tripId, data) {
  const id = data.id || crypto.randomUUID();
  return withTransaction(async (conn) => {
    await tripService.requireActiveTrip(userId, tripId, conn);

    const existing = await repo.findRaw(id, conn);
    if (existing) {
      if (Number(existing.user_id) !== Number(userId) || existing.trip_id !== tripId) {
        throw ApiError.conflict('Itinerary id already in use');
      }
      return { itinerary: await present(existing, conn), created: false };
    }

    await validDestinationIds(data.activities || [], conn);
    const current = await repo.findActiveByTrip(tripId, conn);
    if (current) await repo.softDelete(conn, current.id);

    await repo.insert(conn, tripId, { ...data, id });
    for (const activity of normalisePositions(data.activities || [])) {
      await repo.insertActivity(conn, id, activity);
    }
    return { itinerary: await present(await repo.findRaw(id, conn), conn), created: true, replacedId: current ? current.id : null };
  });
}

async function update(userId, id, data, { expectedVersion } = {}) {
  return withTransaction(async (conn) => {
    const raw = await loadItinerary(userId, id, conn);
    assertActive(raw, 'Itinerary', [raw.trip_deleted_at]);
    assertVersion(raw, expectedVersion ?? data.version, repo.toItinerary);
    await repo.update(conn, id, data);
    return present(await repo.findRaw(id, conn), conn);
  });
}

async function remove(userId, id, { expectedVersion } = {}) {
  return withTransaction(async (conn) => {
    const raw = await loadItinerary(userId, id, conn);
    if (raw.deleted_at) return { alreadyDeleted: true };
    assertVersion(raw, expectedVersion, repo.toItinerary);
    await repo.softDelete(conn, id);
    return { alreadyDeleted: false };
  });
}

async function addActivity(userId, itineraryId, data) {
  const id = data.id || crypto.randomUUID();
  return withTransaction(async (conn) => {
    const it = await loadItinerary(userId, itineraryId, conn);
    assertActive(it, 'Itinerary', [it.trip_deleted_at]);

    const existing = await repo.findActivityRaw(id, conn);
    if (existing) {
      if (Number(existing.user_id) !== Number(userId)) throw ApiError.conflict('Activity id already in use');
      return { activity: repo.toActivity(existing), created: false };
    }
    await validDestinationIds([data], conn);
    const position = data.position ?? (await repo.nextPosition(conn, itineraryId, data.dayNumber));
    await repo.insertActivity(conn, itineraryId, { ...data, id, position });
    return { activity: repo.toActivity(await repo.findActivityRaw(id, conn)), created: true };
  });
}

async function loadActivity(userId, id, conn) {
  return assertOwned(await repo.findActivityRaw(id, conn), userId, 'Activity');
}

async function updateActivity(userId, id, data, { expectedVersion } = {}) {
  return withTransaction(async (conn) => {
    const raw = await loadActivity(userId, id, conn);
    assertActive(raw, 'Activity', [raw.itinerary_deleted_at]);
    assertVersion(raw, expectedVersion ?? data.version, repo.toActivity);
    const start = data.startTime !== undefined ? data.startTime : raw.start_time && String(raw.start_time).slice(0, 5);
    const end = data.endTime !== undefined ? data.endTime : raw.end_time && String(raw.end_time).slice(0, 5);
    if (start && end && end < start) {
      throw ApiError.validation([{ field: 'endTime', message: 'End time must be after the start time' }]);
    }
    if (data.destinationId) await validDestinationIds([data], conn);
    await repo.updateActivity(conn, id, data);
    return repo.toActivity(await repo.findActivityRaw(id, conn));
  });
}

async function removeActivity(userId, id, { expectedVersion } = {}) {
  return withTransaction(async (conn) => {
    const raw = await loadActivity(userId, id, conn);
    if (raw.deleted_at) return { alreadyDeleted: true };
    assertVersion(raw, expectedVersion, repo.toActivity);
    await repo.softDeleteActivity(conn, id);
    return { alreadyDeleted: false };
  });
}

async function reorder(userId, itineraryId, items) {
  return withTransaction(async (conn) => {
    const it = await loadItinerary(userId, itineraryId, conn);
    assertActive(it, 'Itinerary', [it.trip_deleted_at]);
    for (const item of items) {
      const raw = await repo.findActivityRaw(item.id, conn);
      if (!raw || raw.itinerary_id !== itineraryId || raw.deleted_at) {
        throw ApiError.validation([{ field: 'items', message: `Activity ${item.id} is not part of this itinerary` }]);
      }
      await repo.updateActivity(conn, item.id, { dayNumber: item.dayNumber, position: item.position });
    }
    return present(await repo.findRaw(itineraryId, conn), conn);
  });
}

module.exports = {
  groupByDay,
  getForTrip,
  get,
  saveToTrip,
  update,
  remove,
  addActivity,
  updateActivity,
  removeActivity,
  reorder,
};
