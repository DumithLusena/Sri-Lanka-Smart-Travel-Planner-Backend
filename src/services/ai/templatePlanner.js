'use strict';

const { addDays } = require('../../utils/dates');

const TEMPLATE_DISCLAIMER = 'Basic plan generated from the app\'s destination data without AI. '
  + 'Times and costs are rough guides only; check details with official sources before travelling.';

const STYLE_MULTIPLIER = {
  budget: 0.6, comfort: 1, luxury: 2.2, adventure: 0.9, family: 1.1, relaxed: 1,
};

function buildTemplatePlan(input, days, destinations) {
  const pool = destinations.length ? destinations : [];
  const schedule = [];
  let cursor = 0;
  while (schedule.length < days && pool.length) {
    const d = pool[cursor % pool.length];
    const stay = Math.max(1, Math.min(d.recommendedDurationDays, days - schedule.length));
    for (let i = 0; i < stay && schedule.length < days; i += 1) schedule.push({ destination: d, dayOfStay: i });
    cursor += 1;
    if (cursor >= pool.length * 3) break;
  }

  const multiplier = STYLE_MULTIPLIER[input.travelStyle] || 1;
  const outDays = schedule.map(({ destination: d, dayOfStay }, index) => {
    const perDay = Math.round(d.avgDailyCostLkr * input.travellers * multiplier);
    const highlights = d.highlights.length ? d.highlights : [d.name];
    const h1 = highlights[(dayOfStay * 2) % highlights.length];
    const h2 = highlights[(dayOfStay * 2 + 1) % highlights.length];
    const previous = index > 0 ? schedule[index - 1].destination : null;
    const activities = [];
    const isTravelDay = index === 0 || (previous && previous.id !== d.id);
    const afternoon = isTravelDay ? h1 : h2;
    if (isTravelDay) {
      activities.push({
        title: `Travel to ${d.name}`,
        description: `Travel from ${index === 0 ? input.startLocation : previous.name}. Allow extra time for road conditions.`,
        startTime: '07:30', endTime: '11:00', activityType: 'transport', estimatedCost: Math.round(perDay * 0.2),
      });
    } else {
      activities.push({
        title: h1, description: `Morning visit: ${h1}.`, startTime: '08:00', endTime: '11:00',
        activityType: 'sightseeing', estimatedCost: Math.round(perDay * 0.15),
      });
    }
    activities.push(
      {
        title: 'Lunch: local Sri Lankan rice and curry', description: 'Try a local eatery near your base.',
        startTime: '12:30', endTime: '13:30', activityType: 'food', estimatedCost: Math.round(perDay * 0.1),
      },
      {
        title: afternoon, description: d.shortDescription, startTime: '14:30', endTime: '17:30',
        activityType: 'sightseeing', estimatedCost: Math.round(perDay * 0.2),
      },
      {
        title: `Overnight stay (${d.name} area)`, description: 'Check in and rest.', startTime: '19:00', endTime: null,
        activityType: 'accommodation', estimatedCost: Math.round(perDay * 0.35),
      },
    );
    const withMeta = activities.map((a, position) => ({
      position, locationName: d.name, destinationId: d.id, ...a,
    }));
    return {
      dayNumber: index + 1,
      date: addDays(input.startDate, index),
      theme: dayOfStay === 0 ? `Discover ${d.name}` : `More of ${d.name}`,
      baseLocation: d.name,
      destinationId: d.id,
      activities: withMeta,
      estimatedCost: withMeta.reduce((s, a) => s + a.estimatedCost, 0),
    };
  });

  const total = outDays.reduce((s, d) => s + d.estimatedCost, 0);
  const warnings = ['AI was unavailable, so this is a basic plan built from destination data.'];
  if (input.budget > 0 && total > input.budget) warnings.push('The estimated cost is above your budget.');

  return {
    title: `${days}-day Sri Lanka plan from ${input.startLocation}`,
    summary: `A simple route through ${[...new Set(outDays.map((d) => d.baseLocation))].join(', ')} based on your interests.`,
    days: outDays,
    estimatedTotalCost: total,
    currency: 'LKR',
    budgetNotes: null,
    travelTips: pool.slice(0, 3).map((d) => d.travelTips).filter(Boolean),
    uncertainNotes: ['Confirm seasonal conditions and opening times for each destination.'],
    destinationIds: [...new Set(outDays.map((d) => d.destinationId))],
    disclaimer: TEMPLATE_DISCLAIMER,
    verified: false,
    warnings,
  };
}

module.exports = { buildTemplatePlan, TEMPLATE_DISCLAIMER };
