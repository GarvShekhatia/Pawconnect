import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { defaultAnimalService } from '../services/animalService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const nearbyQuerySchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().min(500).max(25000).default(5000),
});

function assertUuid(id, label = 'ID') {
  if (!UUID_REGEX.test(id)) {
    throw new AppError(400, `Invalid ${label} format`);
  }
}

export function createAnimalController(animalService = defaultAnimalService) {
  return {
    async create(req, res, next) {
      try {
        const animal = await animalService.createListing(req.body, req.user);
        return res.status(201).json({ animal });
      } catch (err) {
        return next(err);
      }
    },

    async list(req, res, next) {
      try {
        const filters = {
          listingType: req.query.listingType || undefined,
          species: req.query.species || undefined,
          gender: req.query.gender || undefined,
          size: req.query.size || undefined,
          vaccinated: req.query.vaccinated || undefined,
          sterilized: req.query.sterilized || undefined,
          ageMinMonths: req.query.ageMinMonths !== undefined && req.query.ageMinMonths !== ''
            ? Number(req.query.ageMinMonths)
            : undefined,
          ageMaxMonths: req.query.ageMaxMonths !== undefined && req.query.ageMaxMonths !== ''
            ? Number(req.query.ageMaxMonths)
            : undefined,
          city: req.query.city || undefined,
          q: req.query.q || undefined,
          status: req.query.status || undefined,
          createdBy: req.query.createdBy || undefined,
          publicDiscovery: true,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 12,
        };
        const result = await animalService.listListings(filters, req.user?.id || null);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async nearby(req, res, next) {
      try {
        const geo = nearbyQuerySchema.parse(req.query);
        const filters = {
          latitude: geo.latitude,
          longitude: geo.longitude,
          radius: geo.radius,
          listingType: req.query.listingType || undefined,
          species: req.query.species || undefined,
          gender: req.query.gender || undefined,
          size: req.query.size || undefined,
          vaccinated: req.query.vaccinated || undefined,
          sterilized: req.query.sterilized || undefined,
          ageMinMonths: req.query.ageMinMonths !== undefined && req.query.ageMinMonths !== ''
            ? Number(req.query.ageMinMonths)
            : undefined,
          ageMaxMonths: req.query.ageMaxMonths !== undefined && req.query.ageMaxMonths !== ''
            ? Number(req.query.ageMaxMonths)
            : undefined,
          city: req.query.city || undefined,
          q: req.query.q || undefined,
          status: req.query.status || undefined,
          publicDiscovery: true,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 12,
        };
        const result = await animalService.listListings(filters, req.user?.id || null);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async getById(req, res, next) {
      try {
        assertUuid(req.params.id, 'animal ID');
        const animal = await animalService.getListingById(req.params.id, req.user?.id || null);
        return res.status(200).json({ animal });
      } catch (err) {
        return next(err);
      }
    },

    async update(req, res, next) {
      try {
        assertUuid(req.params.id, 'animal ID');
        const animal = await animalService.updateListing(req.params.id, req.body, req.user);
        return res.status(200).json({ animal });
      } catch (err) {
        return next(err);
      }
    },

    async archive(req, res, next) {
      try {
        assertUuid(req.params.id, 'animal ID');
        const animal = await animalService.archiveListing(req.params.id, req.user);
        return res.status(200).json({ animal });
      } catch (err) {
        return next(err);
      }
    },

    async updateStatus(req, res, next) {
      try {
        assertUuid(req.params.id, 'animal ID');
        const animal = await animalService.updateListingStatus(
          req.params.id,
          req.body.status,
          req.user
        );
        return res.status(200).json({ animal });
      } catch (err) {
        return next(err);
      }
    },

    async uploadImages(req, res, next) {
      try {
        assertUuid(req.params.id, 'animal ID');
        const images = await animalService.uploadListingImages(
          req.params.id,
          req.validatedImages,
          req.user
        );
        return res.status(201).json({ images });
      } catch (err) {
        return next(err);
      }
    },

    async deleteImage(req, res, next) {
      try {
        assertUuid(req.params.id, 'animal ID');
        assertUuid(req.params.imageId, 'image ID');
        const result = await animalService.deleteListingImage(
          req.params.id,
          req.params.imageId,
          req.user
        );
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async setPrimaryImage(req, res, next) {
      try {
        assertUuid(req.params.id, 'animal ID');
        assertUuid(req.params.imageId, 'image ID');
        const result = await animalService.setPrimaryImage(
          req.params.id,
          req.params.imageId,
          req.user
        );
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async report(req, res, next) {
      try {
        assertUuid(req.params.id, 'animal ID');
        const report = await animalService.reportListing(req.params.id, req.body, req.user);
        return res.status(201).json({ report });
      } catch (err) {
        return next(err);
      }
    },

    async analyzeImage(req, res, next) {
      try {
        const analysis = await animalService.analyzeImageSuggestion(
          req.file,
          req.validatedImage
        );
        return res.status(200).json(analysis);
      } catch (err) {
        return next(err);
      }
    },

    async checkDuplicates(req, res, next) {
      try {
        const result = await animalService.checkDuplicateListings(
          req.body,
          req.file || null,
          req.validatedImage || null
        );
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async recommendations(req, res, next) {
      try {
        const limit = req.query.limit ? Number(req.query.limit) : 12;
        const result = await animalService.getRecommendedAdoptions(req.user.id, limit);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },
  };
}
