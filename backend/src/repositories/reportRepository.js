import { query } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';

export function createReportRepository(db = { query }) {
  return {
    async createListingReport({ reporterId, animalId, reason, description }) {
      try {
        const res = await db.query(
          `INSERT INTO reports (reporter_id, target_type, animal_id, reason, description)
           VALUES ($1, 'LISTING', $2, $3, $4)
           RETURNING id, reporter_id, target_type, animal_id, reason, description, status, created_at`,
          [reporterId, animalId, reason, description || null]
        );
        return res.rows[0];
      } catch (err) {
        if (err.code === '23505') {
          throw new AppError(409, 'You already have an open report for this listing');
        }
        throw err;
      }
    },
  };
}

export const defaultReportRepository = createReportRepository();
