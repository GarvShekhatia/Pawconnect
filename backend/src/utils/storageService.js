import crypto from 'node:crypto';
import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { env } from '../config/env.js';
import { s3Client } from '../config/storage.js';

export function buildPublicObjectUrl(objectKey) {
  return `/api/v1/media/${objectKey}`;
}

export function toPublicMediaUrl(urlOrKey) {
  if (!urlOrKey) return null;
  if (urlOrKey.startsWith('/api/v1/media/')) {
    return urlOrKey;
  }

  const normalizedKey = urlOrKey.replace(/^\/+/, '');
  const bucketMarker = `/${env.storage.bucket}/`;
  const markerIndex = urlOrKey.indexOf(bucketMarker);
  if (markerIndex !== -1) {
    const objectKey = urlOrKey.slice(markerIndex + bucketMarker.length).replace(/^\/+/, '');
    if (objectKey) {
      return `/api/v1/media/${objectKey}`;
    }
  }

  if (/^(animals|lost-found|rescues|avatars|medical|orgs)\//.test(normalizedKey)) {
    return `/api/v1/media/${normalizedKey}`;
  }

  return urlOrKey;
}

export function signCloudinaryParams(params, apiSecret) {
  const sorted = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  return crypto.createHash('sha1').update(`${sorted}${apiSecret}`).digest('hex');
}

export function createStorageService({
  provider = env.storage.provider,
  bucket = env.storage.bucket,
  s3 = s3Client,
  cloudinaryConfig = env.storage.cloudinary,
  fetchFn = fetch,
} = {}) {
  async function uploadToCloudinary({ folder, ownerId, buffer, mimeType, ext }) {
    const { cloudName, apiKey, apiSecret, folderPrefix } = cloudinaryConfig;
    const publicId = crypto.randomUUID();
    const targetFolder = `${folderPrefix}/${folder}/${ownerId}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const resourceType = ext === 'pdf' ? 'raw' : 'image';

    const signature = signCloudinaryParams(
      { folder: targetFolder, public_id: publicId, timestamp },
      apiSecret
    );

    const formData = new FormData();
    formData.append('file', new Blob([buffer], { type: mimeType }), `${publicId}.${ext}`);
    formData.append('folder', targetFolder);
    formData.append('public_id', publicId);
    formData.append('timestamp', String(timestamp));
    formData.append('api_key', apiKey);
    formData.append('signature', signature);

    const response = await fetchFn(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`,
      { method: 'POST', body: formData }
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.secure_url) {
      throw new Error(data?.error?.message || `Cloudinary upload failed (${response.status})`);
    }

    return {
      objectKey: `${resourceType}:${data.public_id}`,
      url: data.secure_url,
    };
  }

  async function deleteFromCloudinary(objectKey) {
    const { cloudName, apiKey, apiSecret } = cloudinaryConfig;
    const match = /^(image|raw|video):(.+)$/.exec(objectKey);
    const resourceType = match ? match[1] : 'image';
    const publicId = match ? match[2] : objectKey;
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams(
      { invalidate: 'true', public_id: publicId, timestamp },
      apiSecret
    );

    const body = new URLSearchParams({
      public_id: publicId,
      invalidate: 'true',
      timestamp: String(timestamp),
      api_key: apiKey,
      signature,
    });

    const response = await fetchFn(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/destroy`,
      { method: 'POST', body }
    );
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data?.error?.message || `Cloudinary delete failed (${response.status})`);
    }
  }

  async function pingCloudinary() {
    const { cloudName, apiKey, apiSecret } = cloudinaryConfig;
    const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString('base64');
    const response = await fetchFn(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/ping`,
      { headers: { Authorization: `Basic ${auth}` } }
    );
    if (!response.ok) {
      throw new Error(`Cloudinary ping failed (${response.status})`);
    }
    return response.json().catch(() => ({ status: 'ok' }));
  }

  return {
    async uploadImageToStorage({ folder, ownerId, buffer, mimeType, ext }) {
      if (provider === 'cloudinary') {
        return uploadToCloudinary({ folder, ownerId, buffer, mimeType, ext });
      }
      const objectKey = `${folder}/${ownerId}/${crypto.randomUUID()}.${ext}`;
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: objectKey,
          Body: buffer,
          ContentType: mimeType,
        })
      );
      return {
        objectKey,
        url: buildPublicObjectUrl(objectKey),
      };
    },

    async deleteObjectFromStorage(objectKey) {
      if (!objectKey) return;
      if (provider === 'cloudinary') {
        await deleteFromCloudinary(objectKey);
        return;
      }
      await s3.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: objectKey,
        })
      );
    },

    pingCloudinary,
  };
}

const defaultStorage = createStorageService();

export async function uploadImageToStorage(params) {
  return defaultStorage.uploadImageToStorage(params);
}

export async function deleteObjectFromStorage(objectKey) {
  return defaultStorage.deleteObjectFromStorage(objectKey);
}

export async function pingCloudinaryStorage() {
  return defaultStorage.pingCloudinary();
}
