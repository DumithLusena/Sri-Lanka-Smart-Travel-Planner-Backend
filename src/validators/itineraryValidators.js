'use strict';

const {
  z, uuid, timeHHMM, money, trimmed, optionalText,
} = require('./common');

const ACTIVITY_TYPES = ['sightseeing', 'food', 'transport', 'accommodation', 'activity', 'rest', 'other'];

const timeRangeRefinement = (val, ctx) => {
  if (val.startTime && val.endTime && val.endTime < val.startTime) {
    ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'End time must be after the start time' });
  }
};

const activityFields = {
  dayNumber: z.coerce.number().int().min(1, 'Day must be 1 or more').max(60),
  position: z.coerce.number().int().min(0).max(1000),
  title: trimmed(1, 150, 'Activity title'),
  description: optionalText(1000),
  startTime: timeHHMM.nullable().optional(),
  endTime: timeHHMM.nullable().optional(),
  locationName: optionalText(150),
  destinationId: z.coerce.number().int().positive().nullable().optional(),
  estimatedCost: money,
  activityType: z.enum(ACTIVITY_TYPES),
  isCompleted: z.boolean(),
};

const createActivity = z
  .object({
    id: uuid.optional(),
    ...activityFields,
    position: activityFields.position.optional(),
    estimatedCost: activityFields.estimatedCost.default(0),
    activityType: activityFields.activityType.default('activity'),
    isCompleted: activityFields.isCompleted.default(false),
  })
  .superRefine(timeRangeRefinement);

const updateActivity = z
  .object({
    dayNumber: activityFields.dayNumber.optional(),
    position: activityFields.position.optional(),
    title: activityFields.title.optional(),
    description: activityFields.description,
    startTime: activityFields.startTime,
    endTime: activityFields.endTime,
    locationName: activityFields.locationName,
    destinationId: activityFields.destinationId,
    estimatedCost: activityFields.estimatedCost.optional(),
    activityType: activityFields.activityType.optional(),
    isCompleted: activityFields.isCompleted.optional(),
    version: z.coerce.number().int().positive().optional(),
  })
  .superRefine(timeRangeRefinement)
  .refine((v) => Object.keys(v).some((k) => k !== 'version'), 'Provide at least one field to update');

const saveItinerary = z.object({
  id: uuid.optional(),
  title: trimmed(2, 150, 'Itinerary title'),
  summary: optionalText(5000),
  source: z.enum(['ai', 'manual', 'template']).default('manual'),
  aiModel: optionalText(80),
  disclaimer: optionalText(500),
  generationParams: z.record(z.string(), z.unknown()).nullable().optional(),
  activities: z.array(createActivity).max(300, 'Too many activities').default([]),
});

const updateItinerary = z
  .object({
    title: trimmed(2, 150, 'Itinerary title').optional(),
    summary: optionalText(5000),
    version: z.coerce.number().int().positive().optional(),
  })
  .refine((v) => Object.keys(v).some((k) => k !== 'version'), 'Provide at least one field to update');

const reorderActivities = z.object({
  items: z
    .array(
      z.object({
        id: uuid,
        dayNumber: activityFields.dayNumber,
        position: activityFields.position,
      }),
    )
    .min(1)
    .max(300),
});

const itineraryIdParam = z.object({ itineraryId: uuid });
const activityIdParam = z.object({ activityId: uuid });

module.exports = {
  ACTIVITY_TYPES,
  createActivity,
  updateActivity,
  saveItinerary,
  updateItinerary,
  reorderActivities,
  itineraryIdParam,
  activityIdParam,
};
