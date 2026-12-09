import { AppError } from '../middleware/errorHandler.js';
import { defaultOrganizationService } from '../services/organizationService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(id, label = 'ID') {
  if (!UUID_REGEX.test(id)) {
    throw new AppError(400, `Invalid ${label} format`);
  }
}

export function createOrganizationController(orgService = defaultOrganizationService) {
  return {
    async create(req, res, next) {
      try {
        const organization = await orgService.createOrganization(req.body, req.user);
        return res.status(201).json({ organization });
      } catch (err) {
        return next(err);
      }
    },

    async list(req, res, next) {
      try {
        const result = await orgService.listOrganizations({
          city: req.query.city || undefined,
          verificationStatus: req.query.verificationStatus || undefined,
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
        assertUuid(req.params.id, 'organization ID');
        const organization = await orgService.getById(req.params.id);
        return res.status(200).json({ organization });
      } catch (err) {
        return next(err);
      }
    },

    async update(req, res, next) {
      try {
        assertUuid(req.params.id, 'organization ID');
        const organization = await orgService.updateOrganization(req.params.id, req.body, req.user);
        return res.status(200).json({ organization });
      } catch (err) {
        return next(err);
      }
    },

    async listMembers(req, res, next) {
      try {
        assertUuid(req.params.id, 'organization ID');
        const items = await orgService.listMembers(req.params.id, req.user);
        return res.status(200).json({ items });
      } catch (err) {
        return next(err);
      }
    },

    async addMember(req, res, next) {
      try {
        assertUuid(req.params.id, 'organization ID');
        const items = await orgService.addMember(req.params.id, req.body, req.user);
        return res.status(201).json({ items });
      } catch (err) {
        return next(err);
      }
    },

    async updateMember(req, res, next) {
      try {
        assertUuid(req.params.id, 'organization ID');
        assertUuid(req.params.userId, 'user ID');
        const items = await orgService.updateMember(
          req.params.id,
          req.params.userId,
          req.body,
          req.user
        );
        return res.status(200).json({ items });
      } catch (err) {
        return next(err);
      }
    },
  };
}
