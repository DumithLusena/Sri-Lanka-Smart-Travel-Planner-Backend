"use strict";

const {
  z,
  uuid,
  isoDate,
  money,
  currency,
  trimmed,
  optionalText,
  refineDateRange,
} = require("./common");

const MAX_TRIP_DAYS = 60;

const destinationIds = z
  .array(z.coerce.number().int().positive())
  .max(30, "A trip can include at most 30 destinations")
  .transform((ids) => [...new Set(ids)]);

const tripFields = {
  title: trimmed(2, 120, "Title"),
  description: optionalText(1000),
  startLocation: optionalText(120),
  startDate: isoDate,
  endDate: isoDate,
  travellers: z.coerce
    .number()
    .int()
    .min(1, "At least 1 traveller")
    .max(50, "At most 50 travellers"),
  budget: money,
  currency,
};

const createTrip = refineDateRange(
  z.object({
    id: uuid.optional(),
    ...tripFields,
    travellers: tripFields.travellers.default(1),
    budget: tripFields.budget.default(0),
    currency: tripFields.currency.default("LKR"),
    destinationIds: destinationIds.default([]),
  }),
  MAX_TRIP_DAYS,
);

const updateTrip = refineDateRange(
  z.object({
      title: tripFields.title.optional(),
      description: tripFields.description,
      startLocation: tripFields.startLocation,
      startDate: isoDate.optional(),
      endDate: isoDate.optional(),
      travellers: tripFields.travellers.optional(),
      budget: tripFields.budget.optional(),
      currency: tripFields.currency.optional(),
      destinationIds: destinationIds.optional(),
      version: z.coerce.number().int().positive().optional(),
    })
    .refine(
      (v) => Object.keys(v).some((k) => k !== "version"),
      "Provide at least one field to update",
    ),
  MAX_TRIP_DAYS,
);

const updateBudget = z.object({
  budget: money,
  version: z.coerce.number().int().positive().optional(),
});

const listQuery = z.object({
  status: z.enum(["upcoming", "ongoing", "completed"]).optional(),
});

const tripIdParam = z.object({ tripId: uuid });

const tripDestinationParams = z.object({
  tripId: uuid,
  destinationId: z.coerce.number().int().positive(),
});

const setDestinations = z.object({ destinationIds });
const addDestination = z.object({
  destinationId: z.coerce.number().int().positive(),
});

module.exports = {
  MAX_TRIP_DAYS,
  createTrip,
  updateTrip,
  updateBudget,
  listQuery,
  tripIdParam,
  tripDestinationParams,
  setDestinations,
  addDestination,
};
