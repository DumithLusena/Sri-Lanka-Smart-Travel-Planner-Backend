'use strict';

const { z } = require('zod');
const { daysBetweenInclusive } = require('../utils/dates');

const uuid = z.uuid({ message: 'Must be a valid UUID' });
const isoDate = z.iso.date({ message: 'Must be a date in YYYY-MM-DD format' });
const timeHHMM = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Must be a time in HH:MM format')
  .transform((t) => t.slice(0, 5));
const positiveInt = z.coerce.number().int().positive();
const money = z.coerce
  .number({ message: 'Must be a number' })
  .min(0, 'Must be zero or more')
  .max(9999999999.99, 'Value is too large')
  .transform((v) => Math.round(v * 100) / 100);
const currency = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Must be a 3-letter ISO currency code');

const trimmed = (min, max, label = 'Value') =>
  z
    .string({ message: `${label} is required` })
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters`)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const idParam = z.object({ id: uuid });

function refineDateRange(schema, maxDays, startKey = 'startDate', endKey = 'endDate') {
  return schema.superRefine((val, ctx) => {
    const start = val[startKey];
    const end = val[endKey];
    if (!start || !end) return;
    if (end < start) {
      ctx.addIssue({ code: 'custom', path: [endKey], message: 'End date must be on or after the start date' });
    } else if (daysBetweenInclusive(start, end) > maxDays) {
      ctx.addIssue({ code: 'custom', path: [endKey], message: `Trips can be at most ${maxDays} days long` });
    }
  });
}

module.exports = {
  z,
  uuid,
  isoDate,
  timeHHMM,
  positiveInt,
  money,
  currency,
  trimmed,
  optionalText,
  idParam,
  refineDateRange,
};
