'use strict';

const config = require('../config/env');
const destinationRepo = require('../repositories/destinationRepository');
const { daysBetweenInclusive } = require('../utils/dates');
const { createGeminiProvider } = require('./ai/geminiProvider');
const { AiProviderError, toApiError } = require('./ai/aiErrors');
const { SYSTEM_INSTRUCTION, buildPrompt, categorySlugsFor } = require('./ai/promptBuilder');
const { normalisePlan } = require('./ai/planNormalizer');
const { buildTemplatePlan } = require('./ai/templatePlanner');

let provider = createGeminiProvider(config.ai);

function setProvider(p) {
  provider = p;
}

function status() {
  return {
    configured: provider.isConfigured(),
    provider: provider.name,
    model: provider.isConfigured() ? provider.model : null,
    templateFallbackAvailable: true,
  };
}

async function candidateDestinations(input) {
  return destinationRepo.findPlanningCandidates({
    ids: input.destinationIds,
    region: input.preferredRegion,
    categorySlugs: categorySlugsFor(input.interests),
    limit: 12,
  });
}

function templateResult(input, days, destinations, reason) {
  return {
    source: 'template',
    model: null,
    generatedAt: new Date().toISOString(),
    fallbackReason: reason,
    plan: buildTemplatePlan(input, days, destinations),
  };
}

async function generate(input) {
  const days = daysBetweenInclusive(input.startDate, input.endDate);
  const destinations = await candidateDestinations(input);
  const context = { startDate: input.startDate, days, budget: input.budget, destinations };

  try {
    const prompt = buildPrompt(input, days, destinations);
    let attempt = 0;
    for (;;) {
      attempt += 1;
      const { data, model } = await provider.generateJson({
        systemInstruction: SYSTEM_INSTRUCTION,
        prompt,
        temperature: attempt === 1 ? 0.7 : 0.3,
      });
      try {
        return {
          source: 'ai',
          model,
          generatedAt: new Date().toISOString(),
          plan: normalisePlan(data, context),
        };
      } catch (validationError) {
        if (attempt >= 2) {
          throw new AiProviderError('INVALID_RESPONSE', validationError.message, { cause: validationError });
        }
      }
    }
  } catch (err) {
    if (!(err instanceof AiProviderError)) throw err;
    if (input.allowTemplateFallback) return templateResult(input, days, destinations, err.code);
    throw toApiError(err);
  }
}

module.exports = { generate, status, setProvider };
