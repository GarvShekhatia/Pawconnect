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

  if (/^(animals|rescues|avatars|medical|orgs)\//.test(normalizedKey)) {
    return `/api/v1/media/${normalizedKey}`;
  }

  return urlOrKey;
}

export async function uploadImageToStorage({ folder, ownerId, buffer, mimeType, ext }) {
  const objectKey = `${folder}/${ownerId}/${crypto.randomUUID()}.${ext}`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: env.storage.bucket,
      Key: objectKey,
      Body: buffer,
      ContentType: mimeType,
    })
  );
  return {
    objectKey,
    url: buildPublicObjectUrl(objectKey),
  };
}

export async function deleteObjectFromStorage(objectKey) {
  if (!objectKey) return;
  await s3Client.send(
    new DeleteObjectCommand({
      Bucket: env.storage.bucket,
      Key: objectKey,
    })
  );
}
