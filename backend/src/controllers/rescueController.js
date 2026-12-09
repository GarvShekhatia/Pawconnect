import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { defaultRescueService } from '../services/rescueService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const nearbyQuerySchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().min(500).max(50000).default(10000),
});

function assertUuid(id) {
  if (!UUID_REGEX.test(id)) {
    throw new AppError(400, 'Invalid rescue request ID format');
  }
}

export function createRescueController(rescueService = defaultRescueService) {
  return {
    async create(req, res, next) {
      try {
        const rescue = await rescueService.createRescue(req.body, req.user);
        return res.status(201).json({ rescue });
      } catch (err) {
        return next(err);
      }
    },

    async list(req, res, next) {
      try {
        const result = await rescueService.listRescues({
          status: req.query.status || undefined,
          urgency: req.query.urgency || undefined,
          species: req.query.species || undefined,
          reporterId: req.query.reporterId || undefined,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 12,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async getById(req, res, next) {
      try {
        assertUuid(req.params.id);
        const rescue = await rescueService.getRescueById(req.params.id, req.user || null);
        return res.status(200).json({ rescue });
      } catch (err) {
        return next(err);
      }
    },

    async uploadImages(req, res, next) {
      try {
        assertUuid(req.params.id);
        const images = await rescueService.uploadRescueImages(
          req.params.id,
          req.validatedImages,
          req.user
        );
        return res.status(201).json({ images });
      } catch (err) {
        return next(err);
      }
    },

    async nearby(req, res, next) {
      try {
        const parsed = nearbyQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          throw new AppError(400, 'Valid latitude and longitude query parameters are required');
        }
        const result = await rescueService.getNearbyRescues(parsed.data, req.user);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async assign(req, res, next) {
      try {
        assertUuid(req.params.id);
        const rescue = await rescueService.assignRescue(req.params.id, req.body, req.user);
        return res.status(200).json({ rescue });
      } catch (err) {
        return next(err);
      }
    },

    async accept(req, res, next) {
      try {
        assertUuid(req.params.id);
        const rescue = await rescueService.acceptRescue(req.params.id, req.body, req.user);
        return res.status(200).json({ rescue });
      } catch (err) {
        return next(err);
      }
    },

    async decline(req, res, next) {
      try {
        assertUuid(req.params.id);
        const rescue = await rescueService.declineRescue(req.params.id, req.body, req.user);
        return res.status(200).json({ rescue });
      } catch (err) {
        return next(err);
      }
    },

    async updateStatus(req, res, next) {
      try {
        assertUuid(req.params.id);
        const rescue = await rescueService.updateStatus(req.params.id, req.body, req.user);
        return res.status(200).json({ rescue });
      } catch (err) {
        return next(err);
      }
    },
  };
}
