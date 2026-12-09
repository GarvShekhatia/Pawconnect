import { AppError } from '../middleware/errorHandler.js';
import { defaultAdoptionRepository } from '../repositories/adoptionRepository.js';
import { defaultAnimalRepository } from '../repositories/animalRepository.js';
import { defaultNotificationService } from './notificationService.js';

const ACTIVE_STATUSES = new Set(['PENDING', 'UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED']);
const TERMINAL_STATUSES = new Set(['REJECTED', 'WITHDRAWN', 'COMPLETED']);

const OWNER_TRANSITIONS = {
  PENDING: new Set(['UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED', 'REJECTED']),
  UNDER_REVIEW: new Set(['SHORTLISTED', 'ACCEPTED', 'REJECTED']),
  SHORTLISTED: new Set(['ACCEPTED', 'REJECTED']),
  ACCEPTED: new Set(['COMPLETED', 'REJECTED']),
};

export function toAdoptionDto(row) {
  return {
    id: row.id,
    animalId: row.animal_id,
    applicantId: row.applicant_id,
    reason: row.reason,
    petExperience: row.pet_experience,
    housingType: row.housing_type,
    hasPetPermission: row.has_pet_permission,
    primaryCaregiver: row.primary_caregiver,
    hasOtherPets: row.has_other_pets,
    otherPetsDetails: row.other_pets_details,
    dailyTimeCommitment: row.daily_time_commitment,
    financiallyPrepared: row.financially_prepared,
    willingVetCare: row.willing_vet_care,
    status: row.status,
    reviewerNotes: row.reviewer_notes,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    completedAt: row.completed_at,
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
      areaLabel: row.animal_area_label,
    },
    applicant: {
      id: row.applicant_id,
      fullName: row.applicant_name,
      city: row.applicant_city,
      verificationStatus: row.applicant_verification_status,
    },
    ownerName: row.owner_name,
  };
}

export function createAdoptionService({
  adoptionRepo = defaultAdoptionRepository,
  animalRepo = defaultAnimalRepository,
  notificationService = defaultNotificationService,
} = {}) {
  return {
    async submitApplication(payload, currentUser) {
      const animal = await animalRepo.findRawById(payload.animalId);
      if (!animal || animal.status === 'REMOVED' || animal.status === 'ARCHIVED') {
        throw new AppError(404, 'Animal listing not found');
      }
      if (animal.listing_type !== 'ADOPTION') {
        throw new AppError(400, 'Applications can only be submitted for adoption listings');
      }
      if (animal.status !== 'AVAILABLE') {
        throw new AppError(409, `This animal is currently ${animal.status}`);
      }
      if (animal.created_by === currentUser.id) {
        throw new AppError(400, 'You cannot apply to adopt your own listing');
      }

      const created = await adoptionRepo.create({
        ...payload,
        applicantId: currentUser.id,
      });

      await notificationService.notifyUser({
        userId: animal.created_by,
        title: 'New Adoption Application',
        message: `${currentUser.full_name} applied to adopt ${created.animal_name || created.animal_species}.`,
        notificationType: 'ADOPTION_APPLIED',
        relatedEntityType: 'ADOPTION_APPLICATION',
        relatedEntityId: created.id,
      }).catch(() => {});

      return toAdoptionDto(created);
    },

    async getMyApplications(userId, query) {
      const res = await adoptionRepo.findByApplicant(userId, query);
      return {
        items: res.items.map(toAdoptionDto),
        pagination: res.pagination,
      };
    },

    async getReceivedApplications(userId, query) {
      const res = await adoptionRepo.findReceivedByOwner(userId, query);
      return {
        items: res.items.map(toAdoptionDto),
        pagination: res.pagination,
      };
    },

    async getApplicationById(id, currentUser) {
      const row = await adoptionRepo.findById(id);
      if (!row) {
        throw new AppError(404, 'Adoption application not found');
      }
      const isParticipant =
        row.applicant_id === currentUser.id ||
        row.animal_owner_id === currentUser.id ||
        currentUser.role === 'ADMIN';
      if (!isParticipant) {
        throw new AppError(403, 'You do not have permission to view this application');
      }
      return toAdoptionDto(row);
    },

    async updateStatus(id, { status: nextStatus, reviewerNotes }, currentUser) {
      const existing = await adoptionRepo.findById(id);
      if (!existing) {
        throw new AppError(404, 'Adoption application not found');
      }

      const isApplicant = existing.applicant_id === currentUser.id;
      const isOwnerOrAdmin =
        existing.animal_owner_id === currentUser.id || currentUser.role === 'ADMIN';

      if (nextStatus === 'WITHDRAWN') {
        if (!isApplicant) {
          throw new AppError(403, 'Only the applicant can withdraw this application');
        }
        if (!ACTIVE_STATUSES.has(existing.status)) {
          throw new AppError(409, `Cannot withdraw an application in status ${existing.status}`);
        }
        const updated = await adoptionRepo.updateStatus({
          id,
          expectedVersion: existing.version,
          nextStatus: 'WITHDRAWN',
          reviewerNotes: null,
          reviewedBy: null,
        });
        return toAdoptionDto(updated);
      }

      if (!isOwnerOrAdmin) {
        throw new AppError(403, 'Only the listing owner can review this application');
      }

      if (TERMINAL_STATUSES.has(existing.status)) {
        throw new AppError(
          409,
          `Application is already in terminal status ${existing.status} and cannot transition to ${nextStatus}`
        );
      }

      const allowedNext = OWNER_TRANSITIONS[existing.status];
      if (!allowedNext || !allowedNext.has(nextStatus)) {
        throw new AppError(
          409,
          `Invalid status transition from ${existing.status} to ${nextStatus}`
        );
      }

      if (nextStatus === 'COMPLETED') {
        const result = await adoptionRepo.confirmAdoptionTransactional({
          applicationId: id,
          reviewerId: currentUser.id,
          isAdmin: currentUser.role === 'ADMIN',
          reviewerNotes,
        });

        await notificationService.notifyUser({
          userId: result.application.applicant_id,
          title: 'Adoption Confirmed!',
          message: `Your adoption of ${result.animalName} has been confirmed.`,
          notificationType: 'ADOPTION_STATUS',
          relatedEntityType: 'ADOPTION_APPLICATION',
          relatedEntityId: id,
        }).catch(() => {});

        for (const loserId of result.competingApplicantIds) {
          await notificationService.notifyUser({
            userId: loserId,
            title: 'Adoption Listing Closed',
            message: `${result.animalName} has been adopted by another applicant.`,
            notificationType: 'ADOPTION_STATUS',
            relatedEntityType: 'ANIMAL',
            relatedEntityId: result.application.animal_id,
          }).catch(() => {});
        }

        return toAdoptionDto(result.application);
      }

      const updated = await adoptionRepo.updateStatus({
        id,
        expectedVersion: existing.version,
        nextStatus,
        reviewerNotes,
        reviewedBy: currentUser.id,
      });

      await notificationService.notifyUser({
        userId: updated.applicant_id,
        title: `Application ${nextStatus.replace('_', ' ')}`,
        message: `Your adoption application for ${updated.animal_name || updated.animal_species} is now ${nextStatus}.`,
        notificationType: 'ADOPTION_STATUS',
        relatedEntityType: 'ADOPTION_APPLICATION',
        relatedEntityId: id,
      }).catch(() => {});

      return toAdoptionDto(updated);
    },
  };
}

export const defaultAdoptionService = createAdoptionService();
