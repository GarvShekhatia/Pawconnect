import { AppError } from '../middleware/errorHandler.js';
import { defaultMedicalService } from '../services/medicalService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(id, label = 'ID') {
  if (!UUID_REGEX.test(id)) {
    throw new AppError(400, `Invalid ${label} format`);
  }
}

export function createMedicalController(medicalService = defaultMedicalService) {
  return {
    async listForAnimal(req, res, next) {
      try {
        assertUuid(req.params.id, 'animal ID');
        const records = await medicalService.listForAnimal(req.params.id);
        return res.status(200).json({ items: records });
      } catch (err) {
        return next(err);
      }
    },

    async addForAnimal(req, res, next) {
      try {
        assertUuid(req.params.id, 'animal ID');
        const record = await medicalService.addRecord(req.params.id, req.body, req.user);
        return res.status(201).json({ record });
      } catch (err) {
        return next(err);
      }
    },

    async update(req, res, next) {
      try {
        assertUuid(req.params.id, 'medical record ID');
        const record = await medicalService.updateRecord(req.params.id, req.body, req.user);
        return res.status(200).json({ record });
      } catch (err) {
        return next(err);
      }
    },

    async verify(req, res, next) {
      try {
        assertUuid(req.params.id, 'medical record ID');
        const record = await medicalService.verifyRecord(req.params.id, req.body || {}, req.user);
        return res.status(200).json({ record });
      } catch (err) {
        return next(err);
      }
    },

    async uploadDocument(req, res, next) {
      try {
        assertUuid(req.params.id, 'medical record ID');
        const record = await medicalService.attachDocument(
          req.params.id,
          req.file,
          req.validatedImage,
          req.user
        );
        return res.status(200).json({ record });
      } catch (err) {
        return next(err);
      }
    },
  };
}
