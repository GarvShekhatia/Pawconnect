import { AppError } from '../middleware/errorHandler.js';
import { env } from './env.js';

export async function fetchAiHealth() {
  const response = await fetch(`${env.ai.baseUrl}/health`, {
    method: 'GET',
    headers: {
      'X-Internal-Service-Token': env.ai.apiKey,
    },
    signal: AbortSignal.timeout(env.ai.timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`AI service returned HTTP ${response.status}`);
  }

  return response.json();
}

async function postImageToAi(endpoint, { buffer, filename, mimeType, timeoutMs = 8000 }) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), filename || 'image.jpg');

  const response = await fetch(`${env.ai.baseUrl}${endpoint}`, {
    method: 'POST',
    headers: {
      'X-Internal-Service-Token': env.ai.apiKey,
    },
    body: form,
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`AI endpoint ${endpoint} returned HTTP ${response.status}`);
  }
  return response.json();
}

export async function analyzeImageWithAi({ buffer, filename, mimeType }) {
  try {
    const [classification, quality, suggestions] = await Promise.all([
      postImageToAi('/ai/classify', { buffer, filename, mimeType }),
      postImageToAi('/ai/image-quality', { buffer, filename, mimeType }),
      postImageToAi('/ai/suggest-info', { buffer, filename, mimeType }).catch(() => null),
    ]);

    return {
      aiAvailable: true,
      classification,
      quality,
      suggestions,
    };
  } catch (err) {
    return {
      aiAvailable: false,
      classification: null,
      quality: null,
      suggestions: null,
      fallbackReason: err.message,
    };
  }
}

async function postJsonToAi(endpoint, payload, timeoutMs = 8000) {
  const response = await fetch(`${env.ai.baseUrl}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-Service-Token': env.ai.apiKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (response.status === 409) {
    let detail = 'Embedding model mismatch detected. Re-embed stored images first.';
    try {
      const body = await response.json();
      if (body?.detail) detail = body.detail;
    } catch {}
    throw new AppError(409, detail);
  }

  if (!response.ok) {
    throw new Error(`AI endpoint ${endpoint} returned HTTP ${response.status}`);
  }
  return response.json();
}

export async function generateEmbeddingWithAi({ buffer, filename, mimeType, timeoutMs = 8000 }) {
  try {
    const res = await postImageToAi('/ai/embeddings', { buffer, filename, mimeType, timeoutMs });
    return {
      aiAvailable: true,
      embedding: res.embedding,
      dimension: res.dimension,
      model: res.model,
      version: res.version,
    };
  } catch (err) {
    return {
      aiAvailable: false,
      embedding: null,
      fallbackReason: err.message,
    };
  }
}

export async function matchLostFoundWithAi(payload) {
  try {
    const res = await postJsonToAi('/ai/match', payload);
    return {
      aiAvailable: true,
      model: res.model,
      version: res.version,
      matches: res.matches || [],
    };
  } catch (err) {
    if (err instanceof AppError && err.status === 409) {
      throw err;
    }
    return {
      aiAvailable: false,
      matches: [],
      fallbackReason: err.message,
    };
  }
}

export async function detectDuplicatesWithAi(payload) {
  try {
    const res = await postJsonToAi('/ai/duplicates', payload);
    return {
      aiAvailable: true,
      model: res.model,
      version: res.version,
      potentialDuplicates: res.potential_duplicates || [],
    };
  } catch (err) {
    if (err instanceof AppError && err.status === 409) {
      throw err;
    }
    return {
      aiAvailable: false,
      potentialDuplicates: [],
      fallbackReason: err.message,
    };
  }
}

export async function recommendAdoptionsWithAi(payload) {
  try {
    const res = await postJsonToAi('/ai/recommend', payload);
    return {
      aiAvailable: true,
      weights: res.weights || null,
      disclaimer: res.disclaimer || null,
      recommendations: res.recommendations || [],
    };
  } catch (err) {
    return {
      aiAvailable: false,
      weights: null,
      disclaimer: null,
      recommendations: [],
      fallbackReason: err.message,
    };
  }
}
