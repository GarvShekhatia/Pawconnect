import { AppError } from '../middleware/errorHandler.js';
import { defaultVolunteerRepository } from '../repositories/volunteerRepository.js';

export function toVolunteerProfileDto(row, includeBaseCoords = false) {
  if (!row) return null;
  const dto = {
    userId: row.user_id,
    fullName: row.full_name,
    city: row.city || null,
    role: row.role || null,
    bio: row.bio || '',
    experience: row.experience || '',
    hasTransport: Boolean(row.has_transport),
    serviceRadiusKm: row.service_radius_km,
    isAvailable: Boolean(row.is_available),
    verificationStatus: row.verification_status,
    verifiedAt: row.verified_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (includeBaseCoords && row.base_latitude != null && row.base_longitude != null) {
    dto.baseLocation = {
      latitude: Number(row.base_latitude),
      longitude: Number(row.base_longitude),
    };
  }
  return dto;
}

export function createVolunteerService(volunteerRepo = defaultVolunteerRepository) {
  return {
    async apply(payload, currentUser) {
      const profile = await volunteerRepo.upsertApplication({
        userId: currentUser.id,
        ...payload,
      });
      return toVolunteerProfileDto(profile, true);
    },

    async getMyProfile(currentUser) {
      const [profile, assignments] = await Promise.all([
        volunteerRepo.findByUserId(currentUser.id),
        volunteerRepo.findAssignmentsForVolunteer(currentUser.id),
      ]);

      return {
        profile: toVolunteerProfileDto(profile, true),
        assignments: assignments.map((a) => ({
          id: a.id,
          animalId: a.animal_id,
          species: a.species,
          animalCount: a.animal_count,
          emergencyType: a.emergency_type,
          description: a.description,
          urgency: a.urgency,
          areaLabel: a.area_label,
          status: a.status,
          location: {
            latitude: Number(a.public_latitude),
            longitude: Number(a.public_longitude),
            areaLabel: a.area_label,
            isApproximate: true,
          },
          ...(a.exact_latitude != null
            ? {
                exactLocation: {
                  latitude: Number(a.exact_latitude),
                  longitude: Number(a.exact_longitude),
                },
              }
            : {}),
          createdAt: a.created_at,
          updatedAt: a.updated_at,
        })),
      };
    },

    async updateAvailability(payload, currentUser) {
      const existing = await volunteerRepo.findByUserId(currentUser.id);
      if (!existing) {
        throw new AppError(404, 'Submit a volunteer application before updating availability');
      }
      if (existing.verification_status !== 'VERIFIED') {
        throw new AppError(
          403,
          'Only verified volunteers can activate availability for rescue dispatch'
        );
      }
      const updated = await volunteerRepo.updateAvailability(currentUser.id, payload);
      return toVolunteerProfileDto(updated, true);
    },

    async listVerifiedVolunteers(currentUser, { onlyAvailable = false } = {}) {
      const canView =
        currentUser.role === 'ADMIN' || (await volunteerRepo.isVerifiedOrgStaff(currentUser.id));
      if (!canView) {
        throw new AppError(
          403,
          'Only administrators or verified organization staff can view verified volunteers'
        );
      }
      const rows = await volunteerRepo.findVerifiedVolunteers({ onlyAvailable });
      return rows.map((row) => ({
        userId: row.user_id,
        fullName: row.full_name,
        city: row.city || null,
        hasTransport: Boolean(row.has_transport),
        serviceRadiusKm: row.service_radius_km,
        isAvailable: Boolean(row.is_available),
        verifiedAt: row.verified_at,
      }));
    },
  };
}

export const defaultVolunteerService = createVolunteerService();
