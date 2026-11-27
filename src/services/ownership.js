'use strict';

const ApiError = require('../utils/ApiError');

function assertOwned(raw, userId, resource) {
  if (!raw || Number(raw.user_id) !== Number(userId)) throw ApiError.notFound(resource);
  return raw;
}

function assertActive(raw, resource, extraDeletedFlags = []) {
  if (raw.deleted_at || extraDeletedFlags.some(Boolean)) {
    const err = new ApiError(410, 'DELETED', `${resource} has been deleted`);
    err.deleted = true;
    throw err;
  }
  return raw;
}

function assertVersion(raw, expectedVersion, toPublic) {
  if (expectedVersion !== undefined && expectedVersion !== null && Number(expectedVersion) !== Number(raw.version)) {
    throw ApiError.versionConflict(toPublic(raw));
  }
}

module.exports = { assertOwned, assertActive, assertVersion };
