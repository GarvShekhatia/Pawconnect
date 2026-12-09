import { AppError } from '../middleware/errorHandler.js';
import { defaultAnimalRepository } from '../repositories/animalRepository.js';
import { defaultRescueRepository } from '../repositories/rescueRepository.js';
import { defaultVolunteerRepository } from '../repositories/volunteerRepository.js';
import { defaultNotificationService } from './notificationService.js';
import { approximateCoordinates } from '../utils/geoPrivacy.js';
import { deleteObjectFromStorage, toPublicMediaUrl, uploadImageToStorage } from '../utils/storageService.js';

const MAX_RESCUE_IMAGES = 6;

const BASIC_RESCUE_TRANSITIONS = {
  OPEN: new Set(['RESCUED', 'CLOSED', 'CANCELLED']),
  ASSIGNED: new Set(['RESCUED', 'CLOSED', 'CANCELLED']),
  ACCEPTED: new Set(['IN_PROGRESS', 'RESCUED', 'CLOSED']),
  IN_PROGRESS: new Set(['RESCUED', 'CLOSED']),
  RESCUED: new Set(['CLOSED']),
};

export function toRescueDto(row, includeExact = false) {
  const dto = {
    id: row.id,
    animalId: row.animal_id,
    reporterId: row.reporter_id,
    species: row.species,
    animalCount: row.animal_count,
    emergencyType: row.emergency_type,
    description: row.description,
    urgency: row.urgency,
    location: {
      latitude: Number(row.public_latitude),
      longitude: Number(row.public_longitude),
      areaLabel: row.area_label,
      isApproximate: true,
    },
    status: row.status,
    assignedVolunteerId: row.assigned_volunteer_id || null,
    assignedVolunteerName: row.assigned_volunteer_name || null,
    distanceMeters: row.distance_meters != null ? Number(row.distance_meters) : null,
    completionNotes: row.completion_notes || null,
    completedAt: row.completed_at || null,
    reporter: {
      id: row.reporter_id,
      fullName: row.reporter_name,
      verificationStatus: row.reporter_verification_status || null,
    },
    primaryImageUrl: toPublicMediaUrl(row.primary_image_url || row.images?.[0]?.image_url || null),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (includeExact && row.exact_latitude !== undefined) {
    dto.exactLocation = {
      latitude: Number(row.exact_latitude),
      longitude: Number(row.exact_longitude),
    };
  }

  if (row.images) {
    dto.images = row.images.map((img) => ({
      id: img.id,
      imageUrl: toPublicMediaUrl(img.image_url),
      isPrimary: img.is_primary,
      uploadedAt: img.uploaded_at,
    }));
  }

  if (row.updates) {
    dto.updates = row.updates.map((u) => ({
      id: u.id,
      fromStatus: u.from_status,
      toStatus: u.to_status,
      note: u.note,
      actorName: u.actor_name,
      createdAt: u.created_at,
    }));
  }

  return dto;
}

export function createRescueService({
  rescueRepo = defaultRescueRepository,
  animalRepo = defaultAnimalRepository,
  volunteerRepo = defaultVolunteerRepository,
  notificationService = defaultNotificationService,
  uploadImage = uploadImageToStorage,
  deleteImageObject = deleteObjectFromStorage,
} = {}) {
  return {
    async createRescue(payload, currentUser) {
      const approx = approximateCoordinates(
        payload.latitude,
        payload.longitude,
        currentUser.id
      );

      const rescueId = await rescueRepo.create({
        ...payload,
        exactLatitude: payload.latitude,
        exactLongitude: payload.longitude,
        publicLatitude: approx.latitude,
        publicLongitude: approx.longitude,
        reporterId: currentUser.id,
      });

      const nearbyVolunteers = await volunteerRepo
        .findNearbyAvailableVolunteers({
          latitude: payload.latitude,
          longitude: payload.longitude,
          excludeUserId: currentUser.id,
        })
        .catch(() => []);

      await Promise.allSettled(
        nearbyVolunteers.map((vol) =>
          notificationService.notifyUser({
            userId: vol.user_id,
            title: `Nearby ${payload.urgency} Rescue Alert`,
            message: `${payload.species} (${payload.emergencyType}) reported near ${payload.areaLabel}.`,
            notificationType: 'RESCUE_NEARBY',
            relatedEntityType: 'RESCUE_REQUEST',
            relatedEntityId: rescueId,
          })
        )
      );

      const created = await rescueRepo.findByIdWithDetails(rescueId, true);
      return toRescueDto(created, true);
    },

    async listRescues(filters) {
      const res = await rescueRepo.findMany(filters);
      return {
        items: res.items.map((row) => toRescueDto(row, false)),
        pagination: res.pagination,
      };
    },

    async getNearbyRescues({ latitude, longitude, radius }, currentUser) {
      const [isVol, isStaff] = await Promise.all([
        volunteerRepo.isVerifiedVolunteer(currentUser.id),
        volunteerRepo.isVerifiedOrgStaff(currentUser.id),
      ]);
      if (currentUser.role !== 'ADMIN' && !isVol && !isStaff) {
        throw new AppError(
          403,
          'Only verified volunteers, verified organization staff, or administrators can query nearby rescue requests'
        );
      }

      const rows = await rescueRepo.findNearby({
        latitude,
        longitude,
        radiusMeters: radius,
      });
      return {
        items: rows.map((row) => toRescueDto(row, false)),
      };
    },

    async getRescueById(id, currentUser = null) {
      const raw = await rescueRepo.findRawById(id);
      if (!raw) {
        throw new AppError(404, 'Rescue request not found');
      }
      const isStaff = currentUser ? await volunteerRepo.isVerifiedOrgStaff(currentUser.id) : false;
      const includeExact = Boolean(
        currentUser &&
          (currentUser.id === raw.reporter_id ||
            (currentUser.id === raw.assigned_volunteer_id &&
              ['ACCEPTED', 'IN_PROGRESS', 'RESCUED', 'CLOSED'].includes(raw.status)) ||
            isStaff ||
            currentUser.role === 'ADMIN')
      );
      const full = await rescueRepo.findByIdWithDetails(id, includeExact);
      return toRescueDto(full, includeExact);
    },

    async assignRescue(id, { volunteerId, note }, currentUser) {
      const isStaff = await volunteerRepo.isVerifiedOrgStaff(currentUser.id);
      if (currentUser.role !== 'ADMIN' && !isStaff) {
        throw new AppError(
          403,
          'Only verified organization staff or administrators can dispatch rescue requests'
        );
      }
      const targetVerified = await volunteerRepo.isVerifiedVolunteer(volunteerId);
      if (!targetVerified) {
        throw new AppError(400, 'Target user must have a verified volunteer profile');
      }

      const result = await rescueRepo.assignVolunteer({
        id,
        volunteerId,
        actorId: currentUser.id,
        note,
      });
      if (result.outcome === 'NOT_FOUND') {
        throw new AppError(404, 'Rescue request not found');
      }
      if (result.outcome === 'CONFLICT') {
        throw new AppError(
          409,
          `Rescue request cannot be assigned from status ${result.currentStatus}`
        );
      }

      await notificationService
        .notifyUser({
          userId: volunteerId,
          title: 'Rescue Assignment Dispatched',
          message: 'You have been assigned to a rescue request. Please accept or decline.',
          notificationType: 'RESCUE_ASSIGNED',
          relatedEntityType: 'RESCUE_REQUEST',
          relatedEntityId: id,
        })
        .catch(() => {});

      return this.getRescueById(id, currentUser);
    },

    async acceptRescue(id, { note } = {}, currentUser) {
      const isVol = await volunteerRepo.isVerifiedVolunteer(currentUser.id);
      if (!isVol) {
        throw new AppError(403, 'Only verified volunteers can accept rescue assignments');
      }

      const result = await rescueRepo.acceptExclusive({
        id,
        volunteerId: currentUser.id,
        note,
      });
      if (result.outcome === 'NOT_FOUND') {
        throw new AppError(404, 'Rescue request not found');
      }
      if (result.outcome === 'CONFLICT') {
        throw new AppError(
          409,
          `Rescue request is already ${result.currentStatus} and cannot be accepted`
        );
      }

      if (result.reporterId && result.reporterId !== currentUser.id) {
        await notificationService
          .notifyUser({
            userId: result.reporterId,
            title: 'Rescue Request Accepted',
            message: `${currentUser.full_name} accepted your rescue request and is heading out.`,
            notificationType: 'RESCUE_ACCEPTED',
            relatedEntityType: 'RESCUE_REQUEST',
            relatedEntityId: id,
          })
          .catch(() => {});
      }

      return this.getRescueById(id, currentUser);
    },

    async declineRescue(id, { note } = {}, currentUser) {
      const isVol = await volunteerRepo.isVerifiedVolunteer(currentUser.id);
      if (!isVol) {
        throw new AppError(403, 'Only verified volunteers can decline rescue assignments');
      }

      const result = await rescueRepo.declineDispatch({
        id,
        volunteerId: currentUser.id,
        note,
      });
      if (result.outcome === 'NOT_FOUND') {
        throw new AppError(404, 'Rescue request not found');
      }
      if (result.outcome === 'FORBIDDEN') {
        throw new AppError(403, 'You are not the assigned volunteer for this rescue request');
      }
      if (result.outcome === 'CONFLICT') {
        throw new AppError(
          409,
          `Only ASSIGNED rescue requests can be declined (current: ${result.currentStatus})`
        );
      }

      return this.getRescueById(id, currentUser);
    },

    async uploadRescueImages(id, validatedImages, currentUser) {
      const raw = await rescueRepo.findRawById(id);
      if (!raw) {
        throw new AppError(404, 'Rescue request not found');
      }
      if (raw.reporter_id !== currentUser.id && currentUser.role !== 'ADMIN') {
        throw new AppError(403, 'Only the reporter or an administrator can upload rescue photos');
      }

      const currentCount = await animalRepo.countImages(raw.animal_id);
      if (currentCount + validatedImages.length > MAX_RESCUE_IMAGES) {
        throw new AppError(400, `A rescue report can have at most ${MAX_RESCUE_IMAGES} photos`);
      }

      const uploaded = [];
      try {
        for (const { file, detected } of validatedImages) {
          const stored = await uploadImage({
            folder: 'rescues',
            ownerId: id,
            buffer: file.buffer,
            mimeType: detected.mime,
            ext: detected.ext,
          });
          uploaded.push(stored);
        }
        const rows = await animalRepo.addImages(raw.animal_id, uploaded);
        return rows.map((img) => ({
          id: img.id,
          imageUrl: toPublicMediaUrl(img.image_url),
          isPrimary: img.is_primary,
          uploadedAt: img.uploaded_at,
        }));
      } catch (err) {
        await Promise.allSettled(uploaded.map((item) => deleteImageObject(item.objectKey)));
        throw err;
      }
    },

    async updateStatus(id, { status: nextStatus, note, completionNotes }, currentUser) {
      const raw = await rescueRepo.findRawById(id);
      if (!raw) {
        throw new AppError(404, 'Rescue request not found');
      }
      const isStaff = await volunteerRepo.isVerifiedOrgStaff(currentUser.id);
      const isReporterOrAdmin = raw.reporter_id === currentUser.id || currentUser.role === 'ADMIN';
      const isAssignedVolunteer = raw.assigned_volunteer_id === currentUser.id;
      const isAuthorized =
        isReporterOrAdmin || isAssignedVolunteer || (isStaff && nextStatus === 'CLOSED');
      if (!isAuthorized) {
        throw new AppError(403, 'You do not have permission to update this rescue request');
      }

      if (nextStatus === 'CANCELLED' && !isReporterOrAdmin) {
        throw new AppError(403, 'Only the reporter or an administrator can cancel a rescue request');
      }

      const allowed = BASIC_RESCUE_TRANSITIONS[raw.status];
      if (!allowed || !allowed.has(nextStatus)) {
        throw new AppError(409, `Invalid rescue status transition from ${raw.status} to ${nextStatus}`);
      }

      await rescueRepo.updateStatusWithLog({
        id,
        animalId: raw.animal_id,
        fromStatus: raw.status,
        toStatus: nextStatus,
        note,
        completionNotes,
        actorId: currentUser.id,
      });

      if (raw.reporter_id !== currentUser.id && ['IN_PROGRESS', 'RESCUED'].includes(nextStatus)) {
        await notificationService
          .notifyUser({
            userId: raw.reporter_id,
            title: `Rescue Update: ${nextStatus}`,
            message: note || `Rescue request status changed to ${nextStatus}.`,
            notificationType: 'RESCUE_STATUS_UPDATED',
            relatedEntityType: 'RESCUE_REQUEST',
            relatedEntityId: id,
          })
          .catch(() => {});
      }

      return this.getRescueById(id, currentUser);
    },
  };
}

export const defaultRescueService = createRescueService();
