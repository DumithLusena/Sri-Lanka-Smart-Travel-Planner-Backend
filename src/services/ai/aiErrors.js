'use strict';

const ApiError = require('../../utils/ApiError');

class AiProviderError extends Error {
  constructor(code, message, { status, retryAfterSeconds, cause } = {}) {
    super(message);
    this.name = 'AiProviderError';
    this.code = code;
    this.providerStatus = status;
    this.retryAfterSeconds = retryAfterSeconds;
    if (cause) this.cause = cause;
  }
}

const FALLBACK_CODES = new Set(['MODEL_UNAVAILABLE', 'RATE_LIMITED', 'PROVIDER_UNAVAILABLE']);

function toApiError(err) {
  const details = { templateAvailable: true, reason: err.code };
  let apiError;
  switch (err.code) {
    case 'NOT_CONFIGURED':
      apiError = new ApiError(503, 'AI_NOT_CONFIGURED',
        'AI planning is not configured on this server. You can generate a basic plan from destination data instead.', details);
      break;
    case 'RATE_LIMITED':
      apiError = new ApiError(429, 'AI_RATE_LIMITED',
        'The AI service is busy (free-tier limit reached). Please try again shortly or use a basic plan.', details);
      apiError.retryAfterSeconds = err.retryAfterSeconds || 60;
      break;
    case 'TIMEOUT':
      apiError = new ApiError(504, 'AI_TIMEOUT', 'The AI service took too long to respond. Please try again.', details);
      break;
    case 'INVALID_RESPONSE':
      apiError = new ApiError(502, 'AI_INVALID_RESPONSE',
        'The AI returned an itinerary we could not verify. Please try again.', details);
      break;
    case 'BLOCKED':
      apiError = new ApiError(422, 'AI_BLOCKED',
        'The AI could not create a plan for this request. Try rephrasing your notes.', details);
      break;
    case 'AUTH_FAILED':
    case 'MODEL_UNAVAILABLE':
    case 'PROVIDER_UNAVAILABLE':
    case 'UNREACHABLE':
    default:
      apiError = new ApiError(503, 'AI_UNAVAILABLE',
        'The AI service is temporarily unavailable. You can generate a basic plan from destination data instead.', details);
  }
  return apiError;
}

module.exports = { AiProviderError, FALLBACK_CODES, toApiError };
