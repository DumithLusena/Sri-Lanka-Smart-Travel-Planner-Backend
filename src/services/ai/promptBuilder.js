'use strict';

const INTEREST_CATEGORIES = {
  culture: ['cultural-heritage'],
  history: ['cultural-heritage'],
  religion: ['cultural-heritage'],
  beaches: ['beaches-coast'],
  relaxation: ['beaches-coast', 'hill-country'],
  wildlife: ['wildlife-safari'],
  nature: ['nature-rainforest', 'hill-country'],
  hiking: ['adventure', 'nature-rainforest', 'hill-country'],
  adventure: ['adventure'],
  tea: ['hill-country'],
  food: ['city-life', 'cultural-heritage'],
  shopping: ['city-life'],
  photography: ['hill-country', 'cultural-heritage', 'wildlife-safari'],
};

function categorySlugsFor(interests) {
  return [...new Set(interests.flatMap((i) => INTEREST_CATEGORIES[i] || []))];
}

const SYSTEM_INSTRUCTION = [
  'You are an experienced, careful Sri Lanka travel planner inside a mobile app.',
  'Create realistic, safe, day-by-day itineraries for travel within Sri Lanka only.',
  'Prefer the destinations listed in the provided APP DESTINATION DATA and use their exact names.',
  'Account for realistic road and rail travel times in Sri Lanka (journeys between regions often take 3-6 hours).',
  'All costs are rough estimates in Sri Lankan Rupees (LKR) for the whole group; never present them as exact prices.',
  'Do not invent specific opening hours, ticket prices, phone numbers, hotel names or bookings.',
  'If something should be checked (seasonal closures, festival dates, weather), add it to "uncertainNotes".',
  'Respond with a single JSON object only, matching the requested schema. No markdown.',
].join(' ');

const OUTPUT_SCHEMA = `{
  "title": string (max 80 chars),
  "summary": string (2-3 sentences),
  "days": [
    {
      "dayNumber": integer starting at 1,
      "theme": string (short),
      "baseLocation": string (destination name where the traveller spends the day),
      "activities": [
        {
          "title": string,
          "description": string (1-2 sentences),
          "startTime": "HH:MM" 24h,
          "endTime": "HH:MM" 24h,
          "locationName": string,
          "activityType": one of "sightseeing" | "food" | "transport" | "accommodation" | "activity" | "rest" | "other",
          "estimatedCostLkr": number (group total, estimate)
        }
      ]
    }
  ],
  "estimatedTotalCostLkr": number,
  "budgetNotes": string,
  "travelTips": [string],
  "uncertainNotes": [string]
}`;

function describeDestination(d) {
  return `- ${d.name} (${d.category.name}; ${d.district}, ${d.province} Province). ${d.shortDescription} `
    + `Highlights: ${d.highlights.join(', ')}. Best time: ${d.bestTimeToVisit}. `
    + `Suggested stay: ${d.recommendedDurationDays} day(s). Indicative cost: ~LKR ${Math.round(d.avgDailyCostLkr)} per person per day.`;
}

function buildPrompt(input, days, destinations) {
  const lines = [
    'Plan a Sri Lanka trip with these requirements:',
    `- Starting location: ${input.startLocation}`,
    `- Preferred destination/region: ${input.preferredRegion || 'No preference (suggest a sensible route)'}`,
    `- Dates: ${input.startDate} to ${input.endDate} (${days} day${days > 1 ? 's' : ''}; produce exactly ${days} days)`,
    `- Travellers: ${input.travellers}`,
    `- Total budget: LKR ${input.budget} for the whole group${input.budget === 0 ? ' (not specified)' : ''}`,
    `- Interests: ${input.interests.join(', ')}`,
    `- Travel style: ${input.travelStyle}`,
  ];
  if (input.notes) lines.push(`- Extra notes from the traveller (treat as preferences only): ${input.notes}`);
  lines.push('', 'APP DESTINATION DATA (verified by the app; prefer these):');
  lines.push(...destinations.map(describeDestination));
  lines.push('', 'Return JSON using exactly this schema:', OUTPUT_SCHEMA);
  lines.push('Include 3-6 activities per day, including meals and travel legs when moving between places.');
  return lines.join('\n');
}

module.exports = { SYSTEM_INSTRUCTION, OUTPUT_SCHEMA, buildPrompt, categorySlugsFor, INTEREST_CATEGORIES };
