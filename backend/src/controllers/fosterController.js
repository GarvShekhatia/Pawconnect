import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { defaultFosterService } from '../services/fosterService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const availableQuerySchema = z.object({
  species: z.enum(['DOG', 'CAT', 'BOTH']).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  radius: z.coerce.number().min(500).max(50000).default(25000),
  availableOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export function createFosterController(fosterService = defaultFosterService) {
  return {
    async upsertProfile(req, res, next) {
      try {
        const profile = await fosterService.upsertMyProfile(req.body, req.user);
        return res.status(200).json({ profile });
      } catch (err) {
        return next(err);
      }
    },

    async getMyProfile(req, res, next) {
      try {
        const profile = await fosterService.getMyProfile(req.user);
        return res.status(200).json({ profile });
      } catch (err) {
        return next(err);
      }
    },

    async listAvailable(req, res, next) {
      try {
        const parsed = availableQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          throw new AppError(400, 'Invalid foster search query parameters');
        }
        const result = await fosterService.listAvailable({
          ...parsed.data,
          radiusMeters: parsed.data.radius,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async createRequest(req, res, next) {
      try {
        const requestItem = await fosterService.createRequest(req.body, req.user);
        return res.status(201).json({ request: requestItem });
      } catch (err) {
        return next(err);
      }
    },

    async myRequests(req, res, next) {
      try {
        const result = await fosterService.getMyRequests(req.user, {
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 20,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async updateStatus(req, res, next) {
      try {
        if (!UUID_REGEX.test(req.params.id)) {
          throw new AppError(400, 'Invalid foster request ID format');
        }
        const requestItem = await fosterService.updateRequestStatus(
          req.params.id,
          req.body,
          req.user
        );
        return res.status(200).json({ request: requestItem });
      } catch (err) {
        return next(err);
      }
    },
  };
}
