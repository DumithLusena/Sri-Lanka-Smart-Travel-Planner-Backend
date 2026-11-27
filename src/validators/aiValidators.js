'use strict';

const {
  z, uuid, isoDate, money, trimmed, optionalText, refineDateRange,
} = require('./common');

const MAX_AI_DAYS = 14;
const INTERESTS = [
  'culture', 'history', 'beaches', 'wildlife', 'hiking', 'nature', 'food',
  'adventure', 'relaxation', 'photography', 'religion', 'shopping', 'tea',
];
const TRAVEL_STYLES = ['budget', 'comfort', 'luxury', 'adventure', 'family', 'relaxed'];

const generateItinerary = refineDateRange(
  z.object({
    startLocation: trimmed(2, 120, 'Starting location'),
    preferredRegion: optionalText(120),
    destinationIds: z.array(z.coerce.number().int().positive()).max(10).default([]),
    startDate: isoDate,
    endDate: isoDate,
    travellers: z.coerce.number().int().min(1).max(20),
    budget: money,
    interests: z
      .array(z.enum(INTERESTS))
      .min(1, 'Choose at least one interest')
      .max(8)
      .transform((v) => [...new Set(v)]),
    travelStyle: z.enum(TRAVEL_STYLES),
    notes: optionalText(500),
    tripId: uuid.optional(),
    allowTemplateFallback: z.boolean().default(false),
  }),
  MAX_AI_DAYS,
);

module.exports = { MAX_AI_DAYS, INTERESTS, TRAVEL_STYLES, generateItinerary };
