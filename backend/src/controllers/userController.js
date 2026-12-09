import { AppError } from '../middleware/errorHandler.js';
import { defaultAnimalService } from '../services/animalService.js';
import { defaultUserService } from '../services/userService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createUserController(
  userService = defaultUserService,
  animalService = defaultAnimalService
) {
  return {
    async getMe(req, res, next) {
      try {
        const user = await userService.getPrivateProfile(req.user.id);
        return res.status(200).json({ user });
      } catch (err) {
        return next(err);
      }
    },

    async updateMe(req, res, next) {
      try {
        const user = await userService.updateProfile(req.user.id, req.body);
        return res.status(200).json({ user });
      } catch (err) {
        return next(err);
      }
    },

    async uploadAvatar(req, res, next) {
      try {
        const user = await userService.updateAvatar(
          req.user.id,
          req.file,
          req.validatedImage
        );
        return res.status(200).json({ user });
      } catch (err) {
        return next(err);
      }
    },

    async getPublicById(req, res, next) {
      try {
        if (!UUID_REGEX.test(req.params.id)) {
          throw new AppError(400, 'Invalid user ID format');
        }
        const user = await userService.getPublicProfile(req.params.id);
        return res.status(200).json({ user });
      } catch (err) {
        return next(err);
      }
    },

    async getUserListings(req, res, next) {
      try {
        if (!UUID_REGEX.test(req.params.id)) {
          throw new AppError(400, 'Invalid user ID format');
        }
        const isOwnerOrAdmin = Boolean(
          req.user && (req.user.id === req.params.id || req.user.role === 'ADMIN')
        );
        const result = await animalService.listListings(
          {
            createdBy: req.params.id,
            includeOwnerInactive: isOwnerOrAdmin,
            publicDiscovery: !isOwnerOrAdmin,
            page: req.query.page ? Number(req.query.page) : 1,
            limit: req.query.limit ? Number(req.query.limit) : 12,
          },
          req.user?.id || null
        );
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async saveAnimal(req, res, next) {
      try {
        if (!UUID_REGEX.test(req.params.animalId)) {
          throw new AppError(400, 'Invalid animal ID format');
        }
        const result = await animalService.saveAnimal(req.user.id, req.params.animalId);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async unsaveAnimal(req, res, next) {
      try {
        if (!UUID_REGEX.test(req.params.animalId)) {
          throw new AppError(400, 'Invalid animal ID format');
        }
        const result = await animalService.unsaveAnimal(req.user.id, req.params.animalId);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async getSavedAnimals(req, res, next) {
      try {
        const result = await animalService.getSavedAnimals(req.user.id, {
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 12,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async getPreferences(req, res, next) {
      try {
        const result = await userService.getPreferences(req.user.id);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async updatePreferences(req, res, next) {
      try {
        const result = await userService.updatePreferences(req.user.id, req.body);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },
  };
}
