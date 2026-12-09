import { GetObjectCommand } from '@aws-sdk/client-s3';
import { Router } from 'express';
import { env } from '../config/env.js';
import { s3Client } from '../config/storage.js';
import { AppError } from '../middleware/errorHandler.js';

const ALLOWED_FOLDERS = new Set(['animals', 'lost-found', 'rescues', 'avatars', 'medical', 'orgs']);
const OWNER_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;
const FILE_REGEX = /^[a-zA-Z0-9._-]{1,160}$/;

function inferContentType(filename) {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'pdf') return 'application/pdf';
  return 'image/jpeg';
}

export function createMediaRouter({
  storageClient = s3Client,
  bucketName = env.storage.bucket,
} = {}) {
  const router = Router();

  router.get('/:folder/:ownerId/:filename', async (req, res, next) => {
    try {
      const { folder, ownerId, filename } = req.params;
      if (
        !ALLOWED_FOLDERS.has(folder) ||
        !OWNER_REGEX.test(ownerId) ||
        !FILE_REGEX.test(filename) ||
        filename.includes('..')
      ) {
        throw new AppError(400, 'Invalid media path');
      }

      const objectKey = `${folder}/${ownerId}/${filename}`;
      let obj;
      try {
        obj = await storageClient.send(
          new GetObjectCommand({
            Bucket: bucketName,
            Key: objectKey,
          })
        );
      } catch (err) {
        if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
          throw new AppError(404, 'Media asset not found');
        }
        throw err;
      }

      const contentType = obj.ContentType || inferContentType(filename);
      res.setHeader('Content-Type', contentType);
      if (obj.ContentLength != null) {
        res.setHeader('Content-Length', String(obj.ContentLength));
      }
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (Buffer.isBuffer(obj.Body)) {
        return res.status(200).send(obj.Body);
      }
      if (typeof obj.Body?.pipe === 'function') {
        return obj.Body.pipe(res);
      }
      if (typeof obj.Body?.transformToByteArray === 'function') {
        const bytes = await obj.Body.transformToByteArray();
        return res.status(200).send(Buffer.from(bytes));
      }
      throw new AppError(500, 'Unsupported storage response body');
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
