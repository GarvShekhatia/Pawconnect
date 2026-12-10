import { AppError } from '../middleware/errorHandler.js';
import { defaultAdminRepository } from '../repositories/adminRepository.js';
import { defaultOrganizationRepository } from '../repositories/organizationRepository.js';
import { defaultVolunteerRepository } from '../repositories/volunteerRepository.js';
import { defaultNotificationService } from './notificationService.js';

export function createAdminService(
  adminRepo = defaultAdminRepository,
  volunteerRepo = defaultVolunteerRepository,
  notificationService = defaultNotificationService,
  orgRepo = defaultOrganizationRepository
) {
  return {
    async getDashboardCounts() {
      const counts = await adminRepo.getDashboardCounts();
      return {
        totalUsers: counts.total_users,
        suspendedUsers: counts.suspended_users,
        totalListings: counts.total_listings,
        activeAdoptionListings: counts.active_adoption_listings,
        activeRescueRequests: counts.active_rescue_requests,
        completedAdoptions: counts.completed_adoptions,
        openReports: counts.open_reports,
      };
    },

    async listUsers(filters) {
      const result = await adminRepo.listUsers(filters);
      return {
        items: result.items.map((u) => ({
          id: u.id,
          fullName: u.full_name,
          email: u.email,
          city: u.city,
          role: u.role,
          verificationStatus: u.verification_status,
          volunteerStatus: u.volunteer_status || null,
          isEmailVerified: u.is_email_verified,
          accountStatus: u.account_status,
          suspendedReason: u.suspended_reason,
          suspendedAt: u.suspended_at,
          createdAt: u.created_at,
        })),
        pagination: result.pagination,
      };
    },

    async suspendUser(userId, { reason, adminUser, ipAddress }) {
      if (userId === adminUser.id) {
        throw new AppError(400, 'Administrators cannot suspend their own account');
      }
      const user = await adminRepo.suspendUserWithAudit({
        userId,
        reason,
        actorId: adminUser.id,
        ipAddress,
      });
      if (!user) {
        throw new AppError(404, 'User not found');
      }
      return {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        accountStatus: user.account_status,
        suspendedReason: user.suspended_reason,
        suspendedAt: user.suspended_at,
      };
    },

    async unsuspendUser(userId, { adminUser, ipAddress }) {
      const user = await adminRepo.unsuspendUserWithAudit({
        userId,
        actorId: adminUser.id,
        ipAddress,
      });
      if (!user) {
        throw new AppError(404, 'User not found');
      }
      return {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        accountStatus: user.account_status,
        suspendedReason: user.suspended_reason,
        suspendedAt: user.suspended_at,
      };
    },

    async listReports(filters) {
      const result = await adminRepo.listReports(filters);
      return {
        items: result.items.map((r) => ({
          id: r.id,
          targetType: r.target_type,
          reason: r.reason,
          description: r.description,
          status: r.status,
          resolutionNotes: r.resolution_notes,
          reviewedAt: r.reviewed_at,
          createdAt: r.created_at,
          reporter: {
            id: r.reporter_id,
            fullName: r.reporter_name,
            email: r.reporter_email,
          },
          animal: r.animal_id
            ? {
                id: r.animal_id,
                name: r.animal_name,
                species: r.animal_species,
                listingType: r.animal_listing_type,
                status: r.animal_status,
              }
            : null,
        })),
        pagination: result.pagination,
      };
    },

    async resolveReport(reportId, { status, resolutionNotes, adminUser, ipAddress }) {
      const updated = await adminRepo.resolveReportWithAudit({
        reportId,
        status,
        resolutionNotes,
        actorId: adminUser.id,
        ipAddress,
      });
      if (!updated) {
        throw new AppError(404, 'Report not found');
      }
      return updated;
    },

    async removeListing(animalId, { reason, adminUser, ipAddress }) {
      const removed = await adminRepo.removeListingWithAudit({
        animalId,
        reason,
        actorId: adminUser.id,
        ipAddress,
      });
      if (!removed) {
        throw new AppError(404, 'Listing not found');
      }
      return removed;
    },

    async listAuditLogs(filters) {
      const result = await adminRepo.listAuditLogs(filters);
      return {
        items: result.items.map((log) => ({
          id: log.id,
          action: log.action,
          targetType: log.target_type,
          targetId: log.target_id,
          details: log.details,
          ipAddress: log.ip_address,
          createdAt: log.created_at,
          actor: {
            id: log.actor_id,
            fullName: log.actor_name,
            email: log.actor_email,
          },
        })),
        pagination: result.pagination,
      };
    },

    async listVolunteerApplications(filters) {
      const result = await volunteerRepo.listApplications(filters);
      return {
        items: result.items.map((v) => ({
          userId: v.user_id,
          fullName: v.full_name,
          email: v.email,
          city: v.city,
          bio: v.bio,
          experience: v.experience,
          hasTransport: Boolean(v.has_transport),
          serviceRadiusKm: v.service_radius_km,
          isAvailable: Boolean(v.is_available),
          verificationStatus: v.verification_status,
          verifiedAt: v.verified_at,
          createdAt: v.created_at,
        })),
        pagination: result.pagination,
      };
    },

    async verifyVolunteer(userId, { verificationStatus, note, adminUser, ipAddress }) {
      const updated = await volunteerRepo.verifyVolunteerWithAudit({
        userId,
        verificationStatus,
        actorId: adminUser.id,
        note,
        ipAddress,
      });
      if (!updated) {
        throw new AppError(404, 'Volunteer application not found');
      }

      await notificationService
        .notifyUser({
          userId,
          title:
            verificationStatus === 'VERIFIED'
              ? 'Volunteer Application Verified'
              : `Volunteer Status: ${verificationStatus}`,
          message:
            verificationStatus === 'VERIFIED'
              ? 'Your volunteer profile is verified. You can now set availability and accept rescue tasks.'
              : note || `Your volunteer verification status was updated to ${verificationStatus}.`,
          notificationType: 'VOLUNTEER_VERIFICATION',
          relatedEntityType: 'VOLUNTEER_PROFILE',
          relatedEntityId: userId,
        })
        .catch(() => {});

      return {
        userId: updated.user_id,
        verificationStatus: updated.verification_status,
        verifiedAt: updated.verified_at,
      };
    },

    async verifyOrganization(orgId, { verificationStatus, note, adminUser, ipAddress }) {
      const updated = await orgRepo.verifyWithAudit({
        id: orgId,
        verificationStatus,
        note,
        actorId: adminUser.id,
        ipAddress,
      });
      if (!updated) {
        throw new AppError(404, 'Organization not found');
      }

      await notificationService
        .notifyUser({
          userId: updated.created_by,
          title:
            verificationStatus === 'VERIFIED'
              ? 'Organization Verified'
              : `Organization Status: ${verificationStatus}`,
          message:
            verificationStatus === 'VERIFIED'
              ? `${updated.name} has been verified as a trusted shelter/NGO partner.`
              : note || `${updated.name} verification status updated to ${verificationStatus}.`,
          notificationType: 'VERIFICATION_STATUS',
          relatedEntityType: 'ORGANIZATION',
          relatedEntityId: orgId,
        })
        .catch(() => {});

      return {
        id: updated.id,
        name: updated.name,
        verificationStatus: updated.verification_status,
        verifiedAt: updated.verified_at,
      };
    },

    async getAnalytics() {
      const data = await adminRepo.getAnalytics();
      const s = data.summary || {};
      return {
        summary: {
          totalUsers: s.total_users || 0,
          usersLast30d: s.users_last_30d || 0,
          totalAnimals: s.total_animals || 0,
          animalsLast30d: s.animals_last_30d || 0,
          totalApplications: s.total_applications || 0,
          completedAdoptions: s.completed_adoptions || 0,
          totalRescues: s.total_rescues || 0,
          resolvedRescues: s.resolved_rescues || 0,
          totalFosterAssignments: s.total_foster_assignments || 0,
          activeFosters: s.active_fosters || 0,
          reunitedLostFound: s.reunited_lost_found || 0,
          verifiedOrganizations: s.verified_organizations || 0,
          verifiedVolunteers: s.verified_volunteers || 0,
          savedAdopterPreferences: s.saved_adopter_preferences || 0,
          totalMedicalRecords: s.total_medical_records || 0,
        },
        usersByRole: data.usersByRole,
        listingsBySpecies: data.listingsBySpecies,
        listingsByStatus: data.listingsByStatus,
        adoptionsByStatus: data.adoptionsByStatus,
        rescuesByStatus: data.rescuesByStatus,
        lostFoundByStatus: data.lostFoundByStatus,
        embeddingsByModel: data.embeddingsByModel,
        dailyActivity: data.dailyActivity,
        topAreas: data.topAreas,
      };
    },
  };
}

export const defaultAdminService = createAdminService();
