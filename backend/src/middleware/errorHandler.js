import multer from 'multer';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(status, message, fieldErrors = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    const fieldErrors = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || 'body';
      fieldErrors[key] = issue.message;
    }
    return res.status(400).json({
      timestamp: new Date().toISOString(),
      status: 400,
      error: 'Bad Request',
      message: 'Validation failed',
      path: req.originalUrl,
      fieldErrors,
    });
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the allowed size limit'
        : err.message;
    return res.status(400).json({
      timestamp: new Date().toISOString(),
      status: 400,
      error: 'Bad Request',
      message,
      path: req.originalUrl,
      fieldErrors: {},
    });
  }

  const status = err.status || 500;
  const errorLabel =
    status === 400 ? 'Bad Request'
    : status === 401 ? 'Unauthorized'
    : status === 403 ? 'Forbidden'
    : status === 404 ? 'Not Found'
    : status === 409 ? 'Conflict'
    : status === 429 ? 'Too Many Requests'
    : 'Internal Server Error';

  const message = status >= 500 ? 'An unexpected server error occurred' : err.message;

  return res.status(status).json({
    timestamp: new Date().toISOString(),
    status,
    error: errorLabel,
    message,
    path: req.originalUrl,
    fieldErrors: err.fieldErrors || {},
  });
}
