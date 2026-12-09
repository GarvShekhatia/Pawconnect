import multer from 'multer';
import { AppError } from './errorHandler.js';
import { detectImageMagicType } from '../utils/fileValidation.js';

export function createImageUploadMiddleware({
  fieldName = 'file',
  maxBytes = 2 * 1024 * 1024,
  optional = false,
} = {}) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
  }).single(fieldName);

  return (req, res, next) => {
    upload(req, res, (err) => {
      if (err) {
        return next(err);
      }
      if (!req.file) {
        if (optional) {
          req.validatedImage = null;
          return next();
        }
        return next(new AppError(400, 'An image file is required'));
      }
      const detected = detectImageMagicType(req.file.buffer);
      if (!detected) {
        return next(new AppError(400, 'Unsupported file content. Only JPEG, PNG, and WebP images are allowed.'));
      }
      req.validatedImage = detected;
      return next();
    });
  };
}

export function createMultiImageUploadMiddleware({
  fieldName = 'images',
  maxBytes = 5 * 1024 * 1024,
  maxFiles = 6,
} = {}) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: maxFiles },
  }).array(fieldName, maxFiles);

  return (req, res, next) => {
    upload(req, res, (err) => {
      if (err) {
        return next(err);
      }
      if (!req.files || req.files.length === 0) {
        return next(new AppError(400, 'At least one image file is required'));
      }
      const validated = [];
      for (const file of req.files) {
        const detected = detectImageMagicType(file.buffer);
        if (!detected) {
          return next(
            new AppError(
              400,
              `Unsupported file content in "${file.originalname}". Only JPEG, PNG, and WebP images are allowed.`
            )
          );
        }
        validated.push({ file, detected });
      }
      req.validatedImages = validated;
      return next();
    });
  };
}
