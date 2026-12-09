import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { toPublicMediaUrl } from '../src/utils/storageService.js';

describe('Backend Media Proxy & URL Normalization', () => {
  it('rewrites legacy MinIO URLs to /api/v1/media/ and streams objects without exposing bucket credentials', async () => {
    const sampleJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const app = createApp({
      authRateLimiter: (_req, _res, next) => next(),
      mediaStorage: {
        bucketName: 'pawconnect-media',
        storageClient: {
          async send(cmd) {
            if (cmd?.input?.Key === 'animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/dogesh.jpg') {
              return {
                ContentType: 'image/jpeg',
                ContentLength: sampleJpeg.length,
                Body: sampleJpeg,
              };
            }
            const err = new Error('Not found');
            err.name = 'NoSuchKey';
            throw err;
          },
        },
      },
    });

    expect(
      toPublicMediaUrl(
        'http://localhost:9000/pawconnect-media/animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/dogesh.jpg'
      )
    ).toBe('/api/v1/media/animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/dogesh.jpg');

    const okRes = await request(app).get(
      '/api/v1/media/animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/dogesh.jpg'
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers['content-type']).toMatch(/image\/jpeg/);
    expect(okRes.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(Buffer.from(okRes.body)).toEqual(sampleJpeg);

    const missingRes = await request(app).get(
      '/api/v1/media/animals/03d8b40b-2297-4ec8-8332-0e171c4ac057/missing.jpg'
    );
    expect(missingRes.status).toBe(404);

    const badFolder = await request(app).get(
      '/api/v1/media/private-secrets/03d8b40b-2297-4ec8-8332-0e171c4ac057/secret.txt'
    );
    expect(badFolder.status).toBe(400);
  });
});
