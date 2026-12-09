import { defaultVolunteerService } from '../services/volunteerService.js';

export function createVolunteerController(volunteerService = defaultVolunteerService) {
  return {
    async apply(req, res, next) {
      try {
        const profile = await volunteerService.apply(req.body, req.user);
        return res.status(200).json({ profile });
      } catch (err) {
        return next(err);
      }
    },

    async me(req, res, next) {
      try {
        const result = await volunteerService.getMyProfile(req.user);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async updateAvailability(req, res, next) {
      try {
        const profile = await volunteerService.updateAvailability(req.body, req.user);
        return res.status(200).json({ profile });
      } catch (err) {
        return next(err);
      }
    },

    async listVerified(req, res, next) {
      try {
        const items = await volunteerService.listVerifiedVolunteers(req.user, {
          onlyAvailable: req.query.onlyAvailable === 'true',
        });
        return res.status(200).json({ items });
      } catch (err) {
        return next(err);
      }
    },
  };
}
