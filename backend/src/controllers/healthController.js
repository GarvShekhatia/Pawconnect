import { defaultHealthService } from '../services/healthService.js';

export function createHealthController(healthService = defaultHealthService) {
  return {
    async getHealth(_req, res, next) {
      try {
        const result = await healthService.checkHealth();
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },
  };
}
