'use strict';

const crypto = require('crypto');
const { withTransaction } = require('../config/database');
const ApiError = require('../utils/ApiError');
const { daysBetweenInclusive } = require('../utils/dates');
const tripRepo = require('../repositories/tripRepository');
const destinationRepo = require('../repositories/destinationRepository');
const itineraryRepo = require('../repositories/itineraryRepository');
const { assertOwned, assertActive, assertVersion } = require('./ownership');
const { MAX_TRIP_DAYS } = require('../validators/tripValidators');

const RESOURCE = 'Trip';

async function load(id, userId, conn) {
  return assertOwned(await tripRepo.findRaw(id, conn), userId, RESOURCE);
}

async function present(raw, conn) {
  const ids = await tripRepo.destinationIdsFor([raw.id], conn);
  return tripRepo.toTrip(raw, ids.get(raw.id));
}

async function assertDestinationsExist(ids, conn) {
  if (!ids || !ids.length) return;
  const existing = await destinationRepo.existingIds(ids, conn);
  const missing = ids.filter((id) => !existing.has(id));
  if (missing.length) {
    throw ApiError.validation([{ field: 'destinationIds', message: `Unknown destination id(s): ${missing.join(', ')}` }]);
  }
}

async function list(userId, { status } = {}) {
  const rows = await tripRepo.listByUser(userId);
  const destMap = await tripRepo.destinationIdsFor(rows.map((r) => r.id));
  const trips = rows.map((r) => tripRepo.toTrip(r, destMap.get(r.id)));
  return status ? trips.filter((t) => t.status === status) : trips;
}

async function get(userId, id) {
  const raw = assertActive(await load(id, userId), RESOURCE);
  const trip = await present(raw);
  const destinationRows = await destinationRepo.findByIds(trip.destinationIds);
  const byId = new Map(destinationRows.map((r) => [r.id, destinationRepo.toDestination(r)]));
  const itinerary = await itineraryRepo.findActiveByTrip(id);
  let itinerarySummary = null;
  if (itinerary) {
    const activities = await itineraryRepo.listActivities(itinerary.id);
    itinerarySummary = {
      ...itineraryRepo.toItinerary(itinerary),
      activityCount: activities.length,
      dayCount: new Set(activities.map((a) => a.day_number)).size,
    };
  }
  return {
    ...trip,
    destinations: trip.destinationIds.map((dId) => byId.get(dId)).filter(Boolean),
    itinerary: itinerarySummary,
  };
}

async function create(userId, data) {
  const id = data.id || crypto.randomUUID();
  return withTransaction(async (conn) => {
    const existing = await tripRepo.findRaw(id, conn);
    if (existing) {
      if (Number(existing.user_id) !== Number(userId)) throw ApiError.conflict('Trip id already in use');
      return { trip: await present(existing, conn), created: false };
    }
    await assertDestinationsExist(data.destinationIds, conn);
    await tripRepo.insert(conn, userId, { ...data, id });
    await tripRepo.replaceDestinations(conn, id, data.destinationIds || []);
    return { trip: await present(await tripRepo.findRaw(id, conn), conn), created: true };
  });
}

async function update(userId, id, data, { expectedVersion } = {}) {
  return withTransaction(async (conn) => {
    const raw = assertActive(await load(id, userId, conn), RESOURCE);
    assertVersion(raw, expectedVersion ?? data.version, (r) => tripRepo.toTrip(r));

    const startDate = data.startDate ?? raw.start_date;
    const endDate = data.endDate ?? raw.end_date;
    if (endDate < startDate) {
      throw ApiError.validation([{ field: 'endDate', message: 'End date must be on or after the start date' }]);
    }
    if (daysBetweenInclusive(startDate, endDate) > MAX_TRIP_DAYS) {
      throw ApiError.validation([{ field: 'endDate', message: `Trips can be at most ${MAX_TRIP_DAYS} days long` }]);
    }

    await tripRepo.update(conn, id, data);
    if (data.destinationIds) {
      await assertDestinationsExist(data.destinationIds, conn);
      await tripRepo.replaceDestinations(conn, id, data.destinationIds);
    }
    return present(await tripRepo.findRaw(id, conn), conn);
  });
}

async function remove(userId, id, { expectedVersion } = {}) {
  return withTransaction(async (conn) => {
    const raw = await load(id, userId, conn);
    if (raw.deleted_at) return { alreadyDeleted: true };
    assertVersion(raw, expectedVersion, (r) => tripRepo.toTrip(r));
    await tripRepo.softDeleteCascade(conn, id);
    return { alreadyDeleted: false };
  });
}

async function setDestinations(userId, id, destinationIds) {
  return withTransaction(async (conn) => {
    assertActive(await load(id, userId, conn), RESOURCE);
    await assertDestinationsExist(destinationIds, conn);
    await tripRepo.replaceDestinations(conn, id, destinationIds);
    await tripRepo.bumpVersion(conn, id);
    return present(await tripRepo.findRaw(id, conn), conn);
  });
}

async function addDestination(userId, id, destinationId) {
  return withTransaction(async (conn) => {
    assertActive(await load(id, userId, conn), RESOURCE);
    await assertDestinationsExist([destinationId], conn);
    const added = await tripRepo.addDestination(conn, id, destinationId);
    if (added) await tripRepo.bumpVersion(conn, id);
    return present(await tripRepo.findRaw(id, conn), conn);
  });
}

async function removeDestination(userId, id, destinationId) {
  return withTransaction(async (conn) => {
    assertActive(await load(id, userId, conn), RESOURCE);
    const removed = await tripRepo.removeDestination(conn, id, destinationId);
    if (removed) await tripRepo.bumpVersion(conn, id);
    return present(await tripRepo.findRaw(id, conn), conn);
  });
}

async function requireActiveTrip(userId, id, conn) {
  return assertActive(await load(id, userId, conn), RESOURCE);
}

module.exports = {
  list,
  get,
  create,
  update,
  remove,
  setDestinations,
  addDestination,
  removeDestination,
  requireActiveTrip,
};
