'use strict';

const { AiProviderError, FALLBACK_CODES } = require('./aiErrors');

function createGeminiProvider({
  apiKey, model, fallbackModel, apiBase, timeoutMs, fetchImpl,
}) {
  const doFetch = fetchImpl || ((...args) => globalThis.fetch(...args));

  function isConfigured() {
    return Boolean(apiKey);
  }

  function parseRetryAfter(response, body) {
    const header = Number(response.headers && response.headers.get && response.headers.get('retry-after'));
    if (Number.isFinite(header) && header > 0) return header;
    const details = body && body.error && Array.isArray(body.error.details) ? body.error.details : [];
    const retryInfo = details.find((d) => d && typeof d.retryDelay === 'string');
    if (retryInfo) {
      const secs = parseInt(retryInfo.retryDelay, 10);
      if (Number.isFinite(secs)) return secs;
    }
    return 60;
  }

  function extractJson(text) {
    let t = String(text || '').trim();
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) t = fence[1].trim();
    const first = t.indexOf('{');
    const last = t.lastIndexOf('}');
    if (first === -1 || last <= first) throw new Error('No JSON object in response');
    return JSON.parse(t.slice(first, last + 1));
  }

  async function callModel(modelId, { systemInstruction, prompt, temperature }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await doFetch(`${apiBase}/models/${encodeURIComponent(modelId)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature, responseMimeType: 'application/json', maxOutputTokens: 8192 },
        }),
        signal: controller.signal,
      });
    } catch (err) {
      if (err.name === 'AbortError') throw new AiProviderError('TIMEOUT', 'AI request timed out', { cause: err });
      throw new AiProviderError('UNREACHABLE', 'AI provider unreachable', { cause: err });
    } finally {
      clearTimeout(timer);
    }

    let body;
    try {
      body = await response.json();
    } catch (_) {
      body = null;
    }

    if (!response.ok) {
      const message = (body && body.error && body.error.message) || `HTTP ${response.status}`;
      const status = response.status;
      if (status === 429) {
        throw new AiProviderError('RATE_LIMITED', message, { status, retryAfterSeconds: parseRetryAfter(response, body) });
      }
      if (status === 401 || status === 403 || (status === 400 && /api key/i.test(message))) {
        throw new AiProviderError('AUTH_FAILED', message, { status });
      }
      if (status === 404) throw new AiProviderError('MODEL_UNAVAILABLE', message, { status });
      if (status >= 500) throw new AiProviderError('PROVIDER_UNAVAILABLE', message, { status });
      throw new AiProviderError('INVALID_REQUEST', message, { status });
    }

    if (body && body.promptFeedback && body.promptFeedback.blockReason) {
      throw new AiProviderError('BLOCKED', `Prompt blocked: ${body.promptFeedback.blockReason}`);
    }
    const candidate = body && Array.isArray(body.candidates) ? body.candidates[0] : null;
    if (!candidate) throw new AiProviderError('INVALID_RESPONSE', 'No candidates returned');
    if (['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(candidate.finishReason)) {
      throw new AiProviderError('BLOCKED', `Response blocked: ${candidate.finishReason}`);
    }
    const parts = (candidate.content && candidate.content.parts) || [];
    const text = parts.filter((p) => !p.thought).map((p) => p.text || '').join('');
    try {
      return extractJson(text);
    } catch (err) {
      throw new AiProviderError('INVALID_RESPONSE', 'Response was not valid JSON', { cause: err });
    }
  }

  async function generateJson(request) {
    if (!isConfigured()) throw new AiProviderError('NOT_CONFIGURED', 'GEMINI_API_KEY is not set');
    const models = [model, fallbackModel].filter((m, i, arr) => m && arr.indexOf(m) === i);
    let lastError;
    for (const modelId of models) {
      try {
        const data = await callModel(modelId, { temperature: 0.7, ...request });
        return { data, model: modelId };
      } catch (err) {
        lastError = err;
        if (!(err instanceof AiProviderError) || !FALLBACK_CODES.has(err.code)) throw err;
      }
    }
    throw lastError;
  }

  return { name: 'gemini', isConfigured, generateJson, model, fallbackModel, _extractJson: extractJson };
}

module.exports = { createGeminiProvider };
