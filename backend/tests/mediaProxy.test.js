import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  createStorageService,
  signCloudinaryParams,
  toPublicMediaUrl,
} from '../src/utils/storageService.js';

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

  it('signs, uploads, and deletes assets using the Cloudinary REST driver', async () => {
    const sig = signCloudinaryParams(
      { folder: 'pawconnect/animals/a1', public_id: 'img-1', timestamp: 1700000000 },
      'my_secret'
    );
    expect(sig).toMatch(/^[a-f0-9]{40}$/);

    const calls = [];
    const mockFetch = async (url, init) => {
      calls.push({ url, method: init?.method || 'GET', body: init?.body, headers: init?.headers });
      if (url.endsWith('/image/upload')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              public_id: 'pawconnect/animals/a1/mock-uuid',
              secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/pawconnect/animals/a1/mock-uuid.jpg',
            };
          },
        };
      }
      if (url.endsWith('/image/destroy')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return { result: 'ok' };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return { status: 'ok' };
        },
      };
    };

    const storage = createStorageService({
      provider: 'cloudinary',
      cloudinaryConfig: {
        cloudName: 'demo-cloud',
        apiKey: '123456',
        apiSecret: 'secret-xyz',
        folderPrefix: 'pawconnect',
      },
      fetchFn: mockFetch,
    });

    const uploaded = await storage.uploadImageToStorage({
      folder: 'animals',
      ownerId: 'a1',
      buffer: Buffer.from([0xff, 0xd8, 0xff]),
      mimeType: 'image/jpeg',
      ext: 'jpg',
    });

    expect(uploaded.objectKey).toBe('image:pawconnect/animals/a1/mock-uuid');
    expect(uploaded.url).toBe(
      'https://res.cloudinary.com/demo/image/upload/v1/pawconnect/animals/a1/mock-uuid.jpg'
    );
    expect(toPublicMediaUrl(uploaded.url)).toBe(uploaded.url);

    await storage.deleteObjectFromStorage(uploaded.objectKey);
    const pingRes = await storage.pingCloudinary();
    expect(pingRes.status).toBe('ok');
    expect(calls).toHaveLength(3);
    expect(calls[0].url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(calls[1].url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/destroy');
    expect(calls[2].url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/ping');
  });
});
