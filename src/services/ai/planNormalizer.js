'use strict';

const { z } = require('zod');
const { addDays } = require('../../utils/dates');
const { ACTIVITY_TYPES } = require('../../validators/itineraryValidators');

const timeOrNull = z
  .string()
  .regex(/^([01]?\d|2[0-3]):[0-5]\d/)
  .transform((t) => {
    const [h, m] = t.split(':');
    return `${h.padStart(2, '0')}:${m.slice(0, 2)}`;
  })
  .nullable()
  .catch(null);

const toText = (v) => {
  if (v === null || v === undefined) return undefined;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return v;
};
const text = (max, fallback = undefined) => z
  .preprocess(toText, z.string().trim().transform((s) => s.slice(0, max)).optional())
  .catch(fallback);
const cost = z.coerce.number().min(0).max(10000000).catch(0);

const rawActivity = z.object({
  title: z.preprocess(toText, z.string().trim().min(1).transform((s) => s.slice(0, 150))),
  description: text(1000).optional(),
  startTime: timeOrNull.optional(),
  endTime: timeOrNull.optional(),
  locationName: text(150).optional(),
  activityType: z.enum(ACTIVITY_TYPES).catch('activity').optional(),
  estimatedCostLkr: cost.optional(),
});

const rawDay = z.object({
  dayNumber: z.coerce.number().int().min(1).catch(0).optional(),
  theme: text(120).optional(),
  baseLocation: text(120).optional(),
  activities: z.array(z.unknown()).default([]),
});

const rawPlan = z.object({
  title: text(150),
  summary: text(2000).optional(),
  days: z.array(rawDay).min(1),
  estimatedTotalCostLkr: cost.optional(),
  budgetNotes: text(1000).optional(),
  travelTips: z.array(z.coerce.string()).catch([]).optional(),
  uncertainNotes: z.array(z.coerce.string()).catch([]).optional(),
});

const AI_DISCLAIMER = 'AI-generated suggestion. Costs, times and conditions are estimates and have not been verified. '
  + 'Check opening hours, prices, transport and seasonal closures with official sources before travelling.';

function matchDestination(name, destinations) {
  if (!name) return null;
  const n = name.toLowerCase();
  let best = null;
  for (const d of destinations) {
    const dn = d.name.toLowerCase();
    const short = dn.split(/[ (]/)[0];
    if (n === dn) return d;
    if (n.includes(dn) || dn.includes(n) || (short.length > 3 && n.includes(short))) {
      if (!best || d.name.length > best.name.length) best = d;
    }
  }
  return best;
}

function normalisePlan(raw, { startDate, days, budget, destinations }) {
  const parsed = rawPlan.safeParse(raw);
  if (!parsed.success) {
    const err = new Error('AI plan failed validation');
    err.issues = parsed.error.issues;
    throw err;
  }
  const plan = parsed.data;
  const warnings = [];

  const sortedDays = [...plan.days].sort((a, b) => (a.dayNumber || 0) - (b.dayNumber || 0));
  if (sortedDays.length > days) {
    warnings.push(`The AI suggested ${sortedDays.length} days; the plan was trimmed to your ${days}-day trip.`);
  } else if (sortedDays.length < days) {
    warnings.push(`The AI planned ${sortedDays.length} of ${days} days. You can add activities for the remaining days.`);
  }

  const outDays = sortedDays.slice(0, days).map((day, index) => {
    const activities = day.activities
      .map((a) => rawActivity.safeParse(a))
      .filter((r) => r.success)
      .map((r) => r.data)
      .slice(0, 10)
      .map((a, position) => {
        const dest = matchDestination(a.locationName, destinations) || matchDestination(day.baseLocation, destinations);
        const { startTime } = a;
        const endTime = startTime && a.endTime && a.endTime < startTime ? null : a.endTime;
        return {
          position,
          title: a.title,
          description: a.description || null,
          startTime: startTime || null,
          endTime: endTime || null,
          locationName: a.locationName || day.baseLocation || null,
          destinationId: dest ? dest.id : null,
          activityType: a.activityType || 'activity',
          estimatedCost: Math.round((a.estimatedCostLkr || 0) * 100) / 100,
        };
      });
    const base = matchDestination(day.baseLocation, destinations);
    return {
      dayNumber: index + 1,
      date: addDays(startDate, index),
      theme: day.theme || `Day ${index + 1}`,
      baseLocation: day.baseLocation || (base ? base.name : null),
      destinationId: base ? base.id : null,
      activities,
      estimatedCost: Math.round(activities.reduce((s, a) => s + a.estimatedCost, 0) * 100) / 100,
    };
  });

  if (!outDays.some((d) => d.activities.length > 0)) {
    throw new Error('AI plan contained no valid activities');
  }

  const activityTotal = outDays.reduce((s, d) => s + d.estimatedCost, 0);
  const estimatedTotalCost = Math.round((plan.estimatedTotalCostLkr || activityTotal) * 100) / 100;
  if (budget > 0 && estimatedTotalCost > budget) {
    warnings.push('The estimated cost is above your budget. Consider fewer paid activities or a simpler travel style.');
  }

  return {
    title: plan.title || 'Your Sri Lanka itinerary',
    summary: plan.summary || null,
    days: outDays,
    estimatedTotalCost,
    currency: 'LKR',
    budgetNotes: plan.budgetNotes || null,
    travelTips: (plan.travelTips || []).map((t) => t.slice(0, 300)).slice(0, 8),
    uncertainNotes: (plan.uncertainNotes || []).map((t) => t.slice(0, 300)).slice(0, 8),
    destinationIds: [...new Set(outDays.flatMap((d) => [d.destinationId, ...d.activities.map((a) => a.destinationId)]).filter(Boolean))],
    disclaimer: AI_DISCLAIMER,
    verified: false,
    warnings,
  };
}

module.exports = { normalisePlan, matchDestination, AI_DISCLAIMER };
