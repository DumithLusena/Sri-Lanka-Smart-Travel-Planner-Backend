"use strict";

const ApiError = require("../utils/ApiError");
const { toIso, toMysqlDateTime } = require("../utils/dates");
const syncRepo = require("../repositories/syncRepository");
const tripRepo = require("../repositories/tripRepository");
const itineraryRepo = require("../repositories/itineraryRepository");
const expenseRepo = require("../repositories/expenseRepository");
const tripService = require("./tripService");
const itineraryService = require("./itineraryService");
const expenseService = require("./expenseService");
const savedService = require("./savedService");
const tripValidators = require("../validators/tripValidators");
const itineraryValidators = require("../validators/itineraryValidators");
const expenseValidators = require("../validators/expenseValidators");
const { uuid } = require("../validators/common");
const { formatIssues } = require("../middleware/validate");

function parse(schema, data) {
  const result = schema.safeParse(data || {});
  if (!result.success)
    throw ApiError.validation(formatIssues(result.error.issues));
  const rest = { ...result.data };
  delete rest.version;
  return rest;
}

function requireParent(op, label) {
  const parentId =
    op.parentId || (op.data && (op.data.tripId || op.data.itineraryId));
  if (!uuid.safeParse(parentId).success) {
    throw ApiError.validation([
      { field: "parentId", message: `${label} id is required` },
    ]);
  }
  return parentId;
}

function requireUuid(id) {
  if (!uuid.safeParse(id).success)
    throw ApiError.validation([
      { field: "entityId", message: "Must be a valid UUID" },
    ]);
  return id;
}

async function serverRecord(entity, id) {
  switch (entity) {
    case "trip": {
      const raw = await tripRepo.findRaw(id);
      if (!raw) return null;
      const ids = await tripRepo.destinationIdsFor([id]);
      return tripRepo.toTrip(raw, ids.get(id));
    }
    case "itinerary":
      return itineraryRepo.toItinerary(await itineraryRepo.findRaw(id));
    case "activity":
      return itineraryRepo.toActivity(await itineraryRepo.findActivityRaw(id));
    case "expense":
      return expenseRepo.toExpense(await expenseRepo.findRaw(id));
    default:
      return null;
  }
}

const handlers = {
  trip: {
    create: async (userId, op) =>
      (
        await tripService.create(
          userId,
          parse(tripValidators.createTrip, {
            ...op.data,
            id: requireUuid(op.entityId),
          }),
        )
      ).trip,
    update: (userId, op) =>
      tripService.update(
        userId,
        requireUuid(op.entityId),
        parse(tripValidators.updateTrip, op.data),
        { expectedVersion: op.baseVersion },
      ),
    delete: (userId, op) =>
      tripService.remove(userId, requireUuid(op.entityId), {
        expectedVersion: op.baseVersion,
      }),
  },
  itinerary: {
    create: async (userId, op) =>
      (
        await itineraryService.saveToTrip(
          userId,
          requireParent(op, "Trip"),
          parse(itineraryValidators.saveItinerary, {
            ...op.data,
            id: requireUuid(op.entityId),
          }),
        )
      ).itinerary,
    update: (userId, op) =>
      itineraryService.update(
        userId,
        requireUuid(op.entityId),
        parse(itineraryValidators.updateItinerary, op.data),
        { expectedVersion: op.baseVersion },
      ),
    delete: (userId, op) =>
      itineraryService.remove(userId, requireUuid(op.entityId), {
        expectedVersion: op.baseVersion,
      }),
  },
  activity: {
    create: async (userId, op) =>
      (
        await itineraryService.addActivity(
          userId,
          requireParent(op, "Itinerary"),
          parse(itineraryValidators.createActivity, {
            ...op.data,
            id: requireUuid(op.entityId),
          }),
        )
      ).activity,
    update: (userId, op) =>
      itineraryService.updateActivity(
        userId,
        requireUuid(op.entityId),
        parse(itineraryValidators.updateActivity, op.data),
        { expectedVersion: op.baseVersion },
      ),
    delete: (userId, op) =>
      itineraryService.removeActivity(userId, requireUuid(op.entityId), {
        expectedVersion: op.baseVersion,
      }),
  },
  expense: {
    create: async (userId, op) =>
      (
        await expenseService.create(
          userId,
          requireParent(op, "Trip"),
          parse(expenseValidators.createExpense, {
            ...op.data,
            id: requireUuid(op.entityId),
          }),
        )
      ).expense,
    update: (userId, op) =>
      expenseService.update(
        userId,
        requireUuid(op.entityId),
        parse(expenseValidators.updateExpense, op.data),
        { expectedVersion: op.baseVersion },
      ),
    delete: (userId, op) =>
      expenseService.remove(userId, requireUuid(op.entityId), {
        expectedVersion: op.baseVersion,
      }),
  },
  saved_destination: {
    create: (userId, op) => savedService.save(userId, Number(op.entityId)),
    update: (userId, op) => savedService.save(userId, Number(op.entityId)),
    delete: (userId, op) => savedService.unsave(userId, Number(op.entityId)),
  },
};

async function applyOperation(userId, op) {
  try {
    const record = await handlers[op.entity][op.action](userId, op);
    if (op.action === "delete") {
      return record && record.alreadyDeleted
        ? { status: "applied", reason: "already_deleted", record: null }
        : { status: "applied", record: null };
    }
    return { status: "applied", record };
  } catch (err) {
    if (!(err instanceof ApiError) || err.status >= 500) throw err;
    if (err.code === "VERSION_CONFLICT") {
      return {
        status: "conflict",
        reason: "version_mismatch",
        serverRecord: err.details.current,
      };
    }
    if (err.code === "DELETED") {
      if (op.action === "delete")
        return { status: "applied", reason: "already_deleted", record: null };
      return {
        status: "conflict",
        reason: "deleted_on_server",
        serverRecord: await serverRecord(op.entity, op.entityId),
      };
    }
    if (err.code === "NOT_FOUND" && op.action === "delete") {
      return { status: "applied", reason: "already_absent", record: null };
    }
    return {
      status: "rejected",
      reason: err.code.toLowerCase(),
      message: err.message,
      details: err.details,
    };
  }
}

async function push(userId, operations) {
  const results = [];
  for (const op of operations) {
    const base = {
      opId: op.opId,
      entity: op.entity,
      action: op.action,
      entityId: op.entityId,
    };
    const previous = await syncRepo.findOperation(op.opId);
    if (previous) {
      if (Number(previous.user_id) !== Number(userId)) {
        results.push({ ...base, status: "rejected", reason: "op_id_in_use" });
      } else {
        const stored =
          typeof previous.result === "string"
            ? JSON.parse(previous.result)
            : previous.result;
        results.push({
          ...base,
          ...stored,
          status: "duplicate",
          originalStatus: previous.status,
        });
      }
      continue;
    }
    const outcome = await applyOperation(userId, op);
    await syncRepo.recordOperation({
      opId: op.opId,
      userId,
      entity: op.entity,
      entityId: op.entityId,
      action: op.action,
      status: outcome.status,
      result: outcome,
    });
    results.push({ ...base, ...outcome });
  }
  const count = (s) => results.filter((r) => r.status === s).length;
  return {
    serverTime: toIso(await syncRepo.serverTime()),
    results,
    summary: {
      applied: count("applied"),
      duplicate: count("duplicate"),
      conflict: count("conflict"),
      rejected: count("rejected"),
    },
  };
}

async function pull(userId, sinceIso) {
  const serverTime = await syncRepo.serverTime();
  const since = sinceIso ? toMysqlDateTime(sinceIso) : null;
  const [tripRows, itineraryRows, activityRows, expenseRows, savedIds] =
    await Promise.all([
      tripRepo.changedSince(userId, since),
      itineraryRepo.itinerariesChangedSince(userId, since),
      itineraryRepo.activitiesChangedSince(userId, since),
      expenseRepo.changedSince(userId, since),
      savedService.ids(userId),
    ]);
  const destMap = await tripRepo.destinationIdsFor(tripRows.map((r) => r.id));
  return {
    serverTime: toIso(serverTime),
    since: sinceIso || null,
    full: !sinceIso,
    trips: tripRows.map((r) => tripRepo.toTrip(r, destMap.get(r.id))),
    itineraries: itineraryRows.map(itineraryRepo.toItinerary),
    activities: activityRows.map(itineraryRepo.toActivity),
    expenses: expenseRows.map(expenseRepo.toExpense),
    savedDestinationIds: savedIds,
  };
}

module.exports = { push, pull, applyOperation };
