import { AppError } from '../middleware/errorHandler.js';
import { defaultAnimalRepository } from '../repositories/animalRepository.js';
import { defaultMedicalRepository } from '../repositories/medicalRepository.js';
import { uploadImageToStorage, toPublicMediaUrl } from '../utils/storageService.js';

export function toMedicalRecordDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    animalId: row.animal_id,
    recordType: row.record_type,
    title: row.title,
    description: row.description,
    medicationInfo: row.medication_info || null,
    vetClinicName: row.vet_clinic_name || null,
    vetName: row.vet_name || null,
    documentUrl: toPublicMediaUrl(row.document_url || null),
    treatmentDate: row.treatment_date,
    addedBy: row.added_by,
    addedByName: row.added_by_name,
    organizationId: row.organization_id || null,
    organizationName: row.organization_name || null,
    verificationStatus: row.verification_status,
    verifiedBy: row.verified_by || null,
    verifiedByName: row.verified_by_name || null,
    verifiedAt: row.verified_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createMedicalService({
  medicalRepo = defaultMedicalRepository,
  animalRepo = defaultAnimalRepository,
  uploadImage = uploadImageToStorage,
} = {}) {
  return {
    async addRecord(animalId, payload, currentUser) {
      const animal = await animalRepo.findRawById(animalId);
      if (!animal || ['ARCHIVED', 'REMOVED'].includes(animal.status)) {
        throw new AppError(404, 'Animal listing not found');
      }

      const access = await medicalRepo.checkAnimalCaregiverAccess(animalId, currentUser.id);
      const isOwner = animal.created_by === currentUser.id;
      const isAdmin = currentUser.role === 'ADMIN';
      const isOrgStaff = Boolean(access.verifiedOrgId);

      const canAdd =
        isAdmin ||
        isOwner ||
        access.isActiveFoster ||
        access.isAssignedVolunteer ||
        isOrgStaff;

      if (!canAdd) {
        throw new AppError(
          403,
          'Only the listing owner, active foster caregiver, assigned rescue volunteer, verified org staff, or admin can add medical records'
        );
      }

      // Enforce VET_VERIFIED privilege: ordinary users are ALWAYS forced to USER_ENTERED
      const canVetVerify =
        isAdmin || (isOrgStaff && Boolean(payload.vetClinicName || payload.documentUrl));
      const wantsVetVerify =
        payload.markVetVerified === true || payload.verificationStatus === 'VET_VERIFIED';

      const verificationStatus = canVetVerify && wantsVetVerify ? 'VET_VERIFIED' : 'USER_ENTERED';

      const created = await medicalRepo.create({
        animalId,
        recordType: payload.recordType,
        title: payload.title,
        description: payload.description,
        medicationInfo: payload.medicationInfo,
        vetClinicName: payload.vetClinicName,
        vetName: payload.vetName,
        documentUrl: payload.documentUrl,
        treatmentDate: payload.treatmentDate,
        addedBy: currentUser.id,
        organizationId: isOrgStaff ? access.verifiedOrgId : null,
        verificationStatus,
        verifiedBy: verificationStatus === 'VET_VERIFIED' ? currentUser.id : null,
        verifiedAt: verificationStatus === 'VET_VERIFIED' ? new Date().toISOString() : null,
      });

      return toMedicalRecordDto(created);
    },

    async listForAnimal(animalId) {
      const animal = await animalRepo.findRawById(animalId);
      if (!animal || animal.status === 'REMOVED') {
        throw new AppError(404, 'Animal listing not found');
      }
      const rows = await medicalRepo.findByAnimalId(animalId);
      return rows.map(toMedicalRecordDto);
    },

    async updateRecord(recordId, payload, currentUser) {
      const existing = await medicalRepo.findById(recordId);
      if (!existing) {
        throw new AppError(404, 'Medical record not found');
      }

      const isAdmin = currentUser.role === 'ADMIN';
      if (existing.verification_status === 'VET_VERIFIED') {
        const isVerifyingOrgStaff = existing.organization_id
          ? await medicalRepo.isUserStaffOfOrg(currentUser.id, existing.organization_id)
          : Boolean(await medicalRepo.getVerifiedOrgForUser(currentUser.id));

        if (!isAdmin && !isVerifyingOrgStaff) {
          throw new AppError(
            403,
            'Only verifying organization staff or administrators can edit VET_VERIFIED records'
          );
        }
      } else {
        const canEditUserEntered =
          isAdmin ||
          existing.added_by === currentUser.id ||
          existing.animal_owner_id === currentUser.id;
        if (!canEditUserEntered) {
          throw new AppError(403, 'You do not have permission to edit this medical record');
        }
      }

      const updated = await medicalRepo.update(recordId, payload);
      return toMedicalRecordDto(updated);
    },

    async verifyRecord(recordId, payload, currentUser) {
      const existing = await medicalRepo.findById(recordId);
      if (!existing) {
        throw new AppError(404, 'Medical record not found');
      }

      const isAdmin = currentUser.role === 'ADMIN';
      const verifiedOrgId = await medicalRepo.getVerifiedOrgForUser(currentUser.id);
      if (!isAdmin && !verifiedOrgId) {
        throw new AppError(
          403,
          'Only verified organization staff or administrators can verify medical records'
        );
      }

      if (existing.verification_status === 'VET_VERIFIED') {
        return toMedicalRecordDto(existing);
      }

      const updated = await medicalRepo.verifyRecord(recordId, {
        verifiedBy: currentUser.id,
        organizationId: verifiedOrgId,
        vetClinicName: payload.vetClinicName,
        vetName: payload.vetName,
      });
      return toMedicalRecordDto(updated);
    },

    async attachDocument(recordId, file, detected, currentUser) {
      const existing = await medicalRepo.findById(recordId);
      if (!existing) {
        throw new AppError(404, 'Medical record not found');
      }
      const isAdmin = currentUser.role === 'ADMIN';
      if (existing.verification_status === 'VET_VERIFIED') {
        const isStaff = await medicalRepo.getVerifiedOrgForUser(currentUser.id);
        if (!isAdmin && !isStaff) {
          throw new AppError(403, 'Cannot modify documents on a VET_VERIFIED record');
        }
      } else if (
        !isAdmin &&
        existing.added_by !== currentUser.id &&
        existing.animal_owner_id !== currentUser.id
      ) {
        throw new AppError(403, 'You do not have permission to attach documents to this record');
      }

      const stored = await uploadImage({
        folder: 'medical-docs',
        ownerId: recordId,
        buffer: file.buffer,
        mimeType: detected.mime,
        ext: detected.ext,
      });
      const updated = await medicalRepo.update(recordId, { documentUrl: stored.url });
      return toMedicalRecordDto(updated);
    },
  };
}

export const defaultMedicalService = createMedicalService();
