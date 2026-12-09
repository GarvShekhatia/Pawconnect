import { AppError } from '../middleware/errorHandler.js';
import { defaultAdoptionService } from '../services/adoptionService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(id) {
  if (!UUID_REGEX.test(id)) {
    throw new AppError(400, 'Invalid adoption application ID format');
  }
}

export function createAdoptionController(adoptionService = defaultAdoptionService) {
  return {
    async submit(req, res, next) {
      try {
        const application = await adoptionService.submitApplication(req.body, req.user);
        return res.status(201).json({ application });
      } catch (err) {
        return next(err);
      }
    },

    async myApplications(req, res, next) {
      try {
        const result = await adoptionService.getMyApplications(req.user.id, {
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 20,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async received(req, res, next) {
      try {
        const result = await adoptionService.getReceivedApplications(req.user.id, {
          status: req.query.status || undefined,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 20,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async getById(req, res, next) {
      try {
        assertUuid(req.params.id);
        const application = await adoptionService.getApplicationById(req.params.id, req.user);
        return res.status(200).json({ application });
      } catch (err) {
        return next(err);
      }
    },

    async updateStatus(req, res, next) {
      try {
        assertUuid(req.params.id);
        const application = await adoptionService.updateStatus(
          req.params.id,
          req.body,
          req.user
        );
        return res.status(200).json({ application });
      } catch (err) {
        return next(err);
      }
    },
  };
}
