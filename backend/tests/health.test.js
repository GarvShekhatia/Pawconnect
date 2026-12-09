import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createHealthService } from '../src/services/healthService.js';

describe('GET /api/v1/health', () => {
  it('returns UP when backend, database, storage, and AI service are all reachable', async () => {
    const healthService = createHealthService({
      getPostgisVersion: async () => '3.4 USE_GEOS=1',
      checkBucket: async () => ({}),
      fetchAiHealth: async () => ({ status: 'UP', service: 'pawconnect-ai-service' }),
      bucket: 'pawconnect-media',
    });

    const app = createApp({ healthService });
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('UP');
    expect(res.body.backend.status).toBe('UP');
    expect(res.body.database.status).toBe('UP');
    expect(res.body.database.metadata.postgisVersion).toBe('3.4 USE_GEOS=1');
    expect(res.body.storage.status).toBe('UP');
    expect(res.body.storage.metadata.bucket).toBe('pawconnect-media');
    expect(res.body.aiService.status).toBe('UP');
  });

  it('returns HTTP 200 with DEGRADED when AI service is down', async () => {
    const healthService = createHealthService({
      getPostgisVersion: async () => '3.4',
      checkBucket: async () => ({}),
      fetchAiHealth: async () => {
        throw new Error('ECONNREFUSED');
      },
      bucket: 'pawconnect-media',
    });

    const app = createApp({ healthService });
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('DEGRADED');
    expect(res.body.backend.status).toBe('UP');
    expect(res.body.database.status).toBe('UP');
    expect(res.body.storage.status).toBe('UP');
    expect(res.body.aiService.status).toBe('DOWN');
    expect(res.body.aiService.detail).toContain('ECONNREFUSED');
  });

  it('supports Cloudinary storage health check when STORAGE_PROVIDER=cloudinary', async () => {
    const healthService = createHealthService({
      getPostgisVersion: async () => '3.4',
      storageProvider: 'cloudinary',
      checkCloudinary: async () => ({ status: 'ok' }),
      fetchAiHealth: async () => ({ status: 'UP' }),
    });

    const app = createApp({ healthService });
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('UP');
    expect(res.body.storage.status).toBe('UP');
    expect(res.body.storage.metadata.provider).toBe('cloudinary');
  });

  it('returns structured 404 JSON for unknown routes', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.status).toBe(404);
    expect(res.body.error).toBe('Not Found');
  });
});
