'use strict';

const { z, uuid } = require('./common');

const ENTITIES = ['trip', 'itinerary', 'activity', 'expense', 'saved_destination'];
const ACTIONS = ['create', 'update', 'delete'];

const operation = z.object({
  opId: uuid,
  entity: z.enum(ENTITIES),
  action: z.enum(ACTIONS),
  entityId: z.string().trim().min(1).max(64),
  parentId: z.string().trim().max(64).nullable().optional(),
  baseVersion: z.coerce.number().int().positive().nullable().optional(),
  data: z.record(z.string(), z.unknown()).nullable().optional(),
  clientTimestamp: z.iso.datetime({ offset: true }).optional(),
});

const push = z.object({
  operations: z.array(operation).min(1).max(200),
});

const pullQuery = z.object({
  since: z.iso.datetime({ offset: true, message: 'since must be an ISO-8601 timestamp' }).optional(),
});

module.exports = { ENTITIES, ACTIONS, operation, push, pullQuery };
