import { HeadBucketCommand } from '@aws-sdk/client-s3';
import { fetchAiHealth } from '../config/aiClient.js';
import { env } from '../config/env.js';
import { s3Client } from '../config/storage.js';
import { getPostgisVersion } from '../repositories/healthRepository.js';
import { pingCloudinaryStorage } from '../utils/storageService.js';

function up(detail, metadata = {}) {
  return { status: 'UP', detail, metadata };
}

function down(detail) {
  return { status: 'DOWN', detail, metadata: {} };
}

export function createHealthService(deps = {}) {
  const getDbVersion = deps.getPostgisVersion || getPostgisVersion;
  const storageProvider = deps.storageProvider || env.storage.provider;
  const checkBucket =
    deps.checkBucket ||
    ((bucket) => s3Client.send(new HeadBucketCommand({ Bucket: bucket })));
  const checkCloudinary = deps.checkCloudinary || pingCloudinaryStorage;
  const getAiStatus = deps.fetchAiHealth || fetchAiHealth;
  const bucketName = deps.bucket || env.storage.bucket;

  async function checkDatabase() {
    try {
      const postgisVersion = await getDbVersion();
      return up('PostgreSQL + PostGIS connected', { postgisVersion });
    } catch (err) {
      return down(`Database unavailable: ${err.message}`);
    }
  }

  async function checkStorage() {
    try {
      if (storageProvider === 'cloudinary') {
        await checkCloudinary();
        return up('Cloudinary storage reachable', {
          provider: 'cloudinary',
          cloudName: env.storage.cloudinary?.cloudName || null,
        });
      }
      await checkBucket(bucketName);
      return up('MinIO bucket reachable', { provider: 'minio', bucket: bucketName });
    } catch (err) {
      return down(`Object storage unavailable: ${err.message}`);
    }
  }

  async function checkAiService() {
    try {
      const body = await getAiStatus();
      if (body && String(body.status).toUpperCase() === 'UP') {
        return up('FastAPI AI service reachable', body);
      }
      return down('AI service reported non-UP status');
    } catch (err) {
      return down(
        `AI service unavailable (core app remains operational): ${err.message}`
      );
    }
  }

  async function checkHealth() {
    const backend = up('Node.js Express API running', {
      nodeVersion: process.version,
    });
    const [database, storage, aiService] = await Promise.all([
      checkDatabase(),
      checkStorage(),
      checkAiService(),
    ]);

    const allUp =
      database.status === 'UP' &&
      storage.status === 'UP' &&
      aiService.status === 'UP';

    return {
      status: allUp ? 'UP' : 'DEGRADED',
      timestamp: new Date().toISOString(),
      backend,
      database,
      storage,
      aiService,
    };
  }

  return { checkHealth };
}

export const defaultHealthService = createHealthService();
