import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { defaultLostFoundService } from '../services/lostFoundService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const listQuerySchema = z.object({
  reportType: z.enum(['LOST', 'FOUND']).optional(),
  species: z.enum(['DOG', 'CAT', 'OTHER', 'UNKNOWN']).optional(),
  status: z.enum(['ACTIVE', 'POSSIBLE_MATCH', 'REUNITED', 'CLOSED']).optional(),
  city: z.string().trim().max(100).optional(),
  q: z.string().trim().max(120).optional(),
  reporterId: z.string().uuid().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  radius: z.coerce.number().min(500).max(50000).default(25000),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

function assertUuid(id) {
  if (!UUID_REGEX.test(id)) {
    throw new AppError(400, 'Invalid report ID format');
  }
}

export function createLostFoundController(lostFoundService = defaultLostFoundService) {
  return {
    async create(req, res, next) {
      try {
        const report = await lostFoundService.createReport(req.body, req.user);
        return res.status(201).json({ report });
      } catch (err) {
        return next(err);
      }
    },

    async list(req, res, next) {
      try {
        const parsed = listQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          throw new AppError(400, 'Invalid lost & found filter query parameters');
        }
        const result = await lostFoundService.listReports({
          ...parsed.data,
          radiusMeters: parsed.data.radius,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async getById(req, res, next) {
      try {
        assertUuid(req.params.id);
        const report = await lostFoundService.getReportById(req.params.id, req.user || null);
        return res.status(200).json({ report });
      } catch (err) {
        return next(err);
      }
    },

    async matches(req, res, next) {
      try {
        assertUuid(req.params.id);
        const result = await lostFoundService.getCandidateMatches(req.params.id);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async uploadImages(req, res, next) {
      try {
        assertUuid(req.params.id);
        const images = await lostFoundService.uploadImages(
          req.params.id,
          req.validatedImages,
          req.user
        );
        return res.status(201).json({ images });
      } catch (err) {
        return next(err);
      }
    },

    async updateStatus(req, res, next) {
      try {
        assertUuid(req.params.id);
        const report = await lostFoundService.updateStatus(req.params.id, req.body, req.user);
        return res.status(200).json({ report });
      } catch (err) {
        return next(err);
      }
    },
  };
}
