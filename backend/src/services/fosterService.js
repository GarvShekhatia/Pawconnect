import { AppError } from '../middleware/errorHandler.js';
import { defaultAnimalRepository } from '../repositories/animalRepository.js';
import { defaultFosterRepository } from '../repositories/fosterRepository.js';
import { approximateCoordinates } from '../utils/geoPrivacy.js';
import { defaultNotificationService } from './notificationService.js';

const TRANSITIONS = {
  REQUESTED: new Set(['APPROVED', 'CANCELLED']),
  APPROVED: new Set(['ACTIVE', 'CANCELLED']),
  ACTIVE: new Set(['COMPLETED']),
};

export function toFosterProfileDto(row, includeExact = false) {
  if (!row) return null;
  const dto = {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    city: row.city || null,
    verificationStatus: row.verification_status || null,
    preferredSpecies: row.preferred_species,
    availableFrom: row.available_from,
    availableUntil: row.available_until || null,
    availableSpace: row.available_space,
    capacity: row.capacity,
    areaLabel: row.area_label,
    experience: row.experience || '',
    additionalInfo: row.additional_info || '',
    status: row.status,
    distanceMeters: row.distance_meters != null ? Number(row.distance_meters) : null,
    location: {
      latitude: Number(row.public_latitude),
      longitude: Number(row.public_longitude),
      areaLabel: row.area_label,
      isApproximate: true,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (includeExact && row.exact_latitude != null && row.exact_longitude != null) {
    dto.exactLocation = {
      latitude: Number(row.exact_latitude),
      longitude: Number(row.exact_longitude),
    };
  }
  return dto;
}

export function toFosterRequestDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    animalId: row.animal_id,
    fosterUserId: row.foster_user_id,
    requesterId: row.requester_id,
    startDate: row.start_date,
    endDate: row.end_date || null,
    notes: row.notes || null,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    animal: {
      id: row.animal_id,
      name: row.animal_name,
      species: row.animal_species,
      breed: row.animal_breed,
      listingType: row.animal_listing_type,
      status: row.animal_status,
      ownerId: row.animal_owner_id,
      ownerName: row.owner_name,
      areaLabel: row.animal_area_label,
    },
    fosterUser: {
      id: row.foster_user_id,
      fullName: row.foster_user_name,
      city: row.foster_user_city || null,
    },
    requester: {
      id: row.requester_id,
      fullName: row.requester_name,
      city: row.requester_city || null,
    },
  };
}

export function createFosterService({
  fosterRepo = defaultFosterRepository,
  animalRepo = defaultAnimalRepository,
  notificationService = defaultNotificationService,
} = {}) {
  return {
    async upsertMyProfile(payload, currentUser) {
      if (payload.availableUntil && payload.availableUntil < payload.availableFrom) {
        throw new AppError(400, 'availableUntil must be on or after availableFrom');
      }
      const approx = approximateCoordinates(
        payload.latitude,
        payload.longitude,
        currentUser.id
      );

      const profile = await fosterRepo.upsertProfile({
        userId: currentUser.id,
        preferredSpecies: payload.preferredSpecies,
        availableFrom: payload.availableFrom,
        availableUntil: payload.availableUntil,
        availableSpace: payload.availableSpace,
        capacity: payload.capacity,
        exactLatitude: payload.latitude,
        exactLongitude: payload.longitude,
        publicLatitude: approx.latitude,
        publicLongitude: approx.longitude,
        areaLabel: payload.areaLabel,
        experience: payload.experience,
        additionalInfo: payload.additionalInfo,
        status: payload.status || 'AVAILABLE',
      });
      return toFosterProfileDto(profile, true);
    },

    async getMyProfile(currentUser) {
      const profile = await fosterRepo.findProfileByUserId(currentUser.id, true);
      return toFosterProfileDto(profile, true);
    },

    async listAvailable(filters) {
      const result = await fosterRepo.findAvailableProfiles(filters);
      return {
        items: result.items.map((row) => toFosterProfileDto(row, false)),
        pagination: result.pagination,
      };
    },

    async createRequest(payload, currentUser) {
      if (payload.endDate && payload.endDate < payload.startDate) {
        throw new AppError(400, 'endDate must be on or after startDate');
      }

      const animal = await animalRepo.findRawById(payload.animalId);
      if (!animal || ['ARCHIVED', 'REMOVED'].includes(animal.status)) {
        throw new AppError(404, 'Animal listing not found');
      }
      if (!['AVAILABLE', 'PENDING'].includes(animal.status)) {
        throw new AppError(409, `Animal is currently ${animal.status} and unavailable for foster`);
      }

      const isOwnerOrAdmin = animal.created_by === currentUser.id || currentUser.role === 'ADMIN';
      let fosterUserId;
      let notifyTargetId;

      if (payload.fosterUserId && payload.fosterUserId !== currentUser.id) {
        // Owner requesting a specific foster caregiver
        if (!isOwnerOrAdmin) {
          throw new AppError(
            403,
            'Only the animal listing owner or administrator can request a specific foster caregiver'
          );
        }
        const targetProfile = await fosterRepo.findProfileByUserId(payload.fosterUserId, false);
        if (!targetProfile) {
          throw new AppError(404, 'Foster caregiver profile not found');
        }
        if (targetProfile.status !== 'AVAILABLE') {
          throw new AppError(409, 'Selected foster caregiver is not currently available');
        }
        if (payload.fosterUserId === animal.created_by) {
          throw new AppError(400, 'An owner cannot foster their own listing');
        }
        fosterUserId = payload.fosterUserId;
        notifyTargetId = fosterUserId;
      } else {
        // Caregiver offering to foster a listing
        if (animal.created_by === currentUser.id) {
          throw new AppError(400, 'You cannot submit a foster offer on your own listing');
        }
        if (!['FOSTER', 'ADOPTION', 'RESCUE'].includes(animal.listing_type)) {
          throw new AppError(400, 'This listing type cannot be fostered');
        }
        const myProfile = await fosterRepo.findProfileByUserId(currentUser.id, false);
        if (!myProfile) {
          throw new AppError(
            400,
            'Please create your foster caregiver profile before offering to foster an animal'
          );
        }
        fosterUserId = currentUser.id;
        notifyTargetId = animal.created_by;
      }

      try {
        const created = await fosterRepo.createRequest({
          animalId: payload.animalId,
          fosterUserId,
          requesterId: currentUser.id,
          startDate: payload.startDate,
          endDate: payload.endDate,
          notes: payload.notes,
        });

        await notificationService
          .notifyUser({
            userId: notifyTargetId,
            title: 'New Foster Request',
            message: `${currentUser.full_name} submitted a foster request for ${created.animal_name || created.animal_species}.`,
            notificationType: 'FOSTER_REQUEST',
            relatedEntityType: 'FOSTER_REQUEST',
            relatedEntityId: created.id,
          })
          .catch(() => {});

        return toFosterRequestDto(created);
      } catch (err) {
        if (err.code === '23505') {
          throw new AppError(409, 'An active foster request already exists for this animal and caregiver');
        }
        throw err;
      }
    },

    async getMyRequests(currentUser, query) {
      const res = await fosterRepo.findRequestsForUser(currentUser.id, query);
      return {
        items: res.items.map(toFosterRequestDto),
        pagination: res.pagination,
      };
    },

    async updateRequestStatus(id, { status: nextStatus, notes }, currentUser) {
      const existing = await fosterRepo.findRequestById(id);
      if (!existing) {
        throw new AppError(404, 'Foster request not found');
      }

      const isOwner = existing.animal_owner_id === currentUser.id;
      const isFosterUser = existing.foster_user_id === currentUser.id;
      const isRequester = existing.requester_id === currentUser.id;
      const isAdmin = currentUser.role === 'ADMIN';

      if (!isOwner && !isFosterUser && !isRequester && !isAdmin) {
        throw new AppError(403, 'You do not have permission to update this foster request');
      }

      const allowed = TRANSITIONS[existing.status];
      if (!allowed || !allowed.has(nextStatus)) {
        throw new AppError(
          409,
          `Invalid foster transition from ${existing.status} to ${nextStatus}`
        );
      }

      // Target approver for REQUESTED -> APPROVED:
      // If requester was owner inviting fosterUser -> fosterUser approves.
      // Otherwise (fosterUser offered) -> animal owner approves.
      if (nextStatus === 'APPROVED') {
        const approverId =
          existing.requester_id === existing.animal_owner_id
            ? existing.foster_user_id
            : existing.animal_owner_id;
        if (currentUser.id !== approverId && !isAdmin) {
          throw new AppError(403, 'Only the recipient party or admin can approve this foster request');
        }
      }

      try {
        const updated = await fosterRepo.transitionStatus({
          id,
          animalId: existing.animal_id,
          fosterUserId: existing.foster_user_id,
          nextStatus,
          notes,
        });

        const counterpartId =
          currentUser.id === existing.foster_user_id
            ? existing.animal_owner_id
            : existing.foster_user_id;

        if (counterpartId && counterpartId !== currentUser.id) {
          await notificationService
            .notifyUser({
              userId: counterpartId,
              title: `Foster Placement ${nextStatus}`,
              message: `Foster request for ${existing.animal_name || existing.animal_species} is now ${nextStatus}.`,
              notificationType: 'FOSTER_STATUS_UPDATED',
              relatedEntityType: 'FOSTER_REQUEST',
              relatedEntityId: id,
            })
            .catch(() => {});
        }

        return toFosterRequestDto(updated);
      } catch (err) {
        if (err.code === '23505') {
          throw new AppError(409, 'This animal already has an approved or active foster placement');
        }
        throw err;
      }
    },
  };
}

export const defaultFosterService = createFosterService();
