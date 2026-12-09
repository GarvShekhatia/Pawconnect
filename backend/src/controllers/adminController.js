import { AppError } from '../middleware/errorHandler.js';
import { defaultAdminService } from '../services/adminService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(id, label = 'ID') {
  if (!UUID_REGEX.test(id)) {
    throw new AppError(400, `Invalid ${label} format`);
  }
}

export function createAdminController(adminService = defaultAdminService) {
  return {
    async dashboard(_req, res, next) {
      try {
        const counts = await adminService.getDashboardCounts();
        return res.status(200).json({ counts });
      } catch (err) {
        return next(err);
      }
    },

    async listUsers(req, res, next) {
      try {
        const result = await adminService.listUsers({
          role: req.query.role || undefined,
          accountStatus: req.query.accountStatus || undefined,
          q: req.query.q || undefined,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 20,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async suspendUser(req, res, next) {
      try {
        assertUuid(req.params.id, 'user ID');
        const user = await adminService.suspendUser(req.params.id, {
          reason: req.body.reason,
          adminUser: req.user,
          ipAddress: req.ip,
        });
        return res.status(200).json({ user });
      } catch (err) {
        return next(err);
      }
    },

    async unsuspendUser(req, res, next) {
      try {
        assertUuid(req.params.id, 'user ID');
        const user = await adminService.unsuspendUser(req.params.id, {
          adminUser: req.user,
          ipAddress: req.ip,
        });
        return res.status(200).json({ user });
      } catch (err) {
        return next(err);
      }
    },

    async listReports(req, res, next) {
      try {
        const result = await adminService.listReports({
          status: req.query.status || undefined,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 20,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async resolveReport(req, res, next) {
      try {
        assertUuid(req.params.id, 'report ID');
        const report = await adminService.resolveReport(req.params.id, {
          status: req.body.status,
          resolutionNotes: req.body.resolutionNotes,
          adminUser: req.user,
          ipAddress: req.ip,
        });
        return res.status(200).json({ report });
      } catch (err) {
        return next(err);
      }
    },

    async removeListing(req, res, next) {
      try {
        assertUuid(req.params.id, 'listing ID');
        const listing = await adminService.removeListing(req.params.id, {
          reason: req.body?.reason,
          adminUser: req.user,
          ipAddress: req.ip,
        });
        return res.status(200).json({ listing });
      } catch (err) {
        return next(err);
      }
    },

    async listAuditLogs(req, res, next) {
      try {
        const result = await adminService.listAuditLogs({
          action: req.query.action || undefined,
          targetType: req.query.targetType || undefined,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 25,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async listVolunteerApplications(req, res, next) {
      try {
        const result = await adminService.listVolunteerApplications({
          verificationStatus: req.query.verificationStatus || undefined,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 20,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async verifyVolunteer(req, res, next) {
      try {
        assertUuid(req.params.userId, 'volunteer user ID');
        const volunteer = await adminService.verifyVolunteer(req.params.userId, {
          verificationStatus: req.body.verificationStatus,
          note: req.body.note,
          adminUser: req.user,
          ipAddress: req.ip,
        });
        return res.status(200).json({ volunteer });
      } catch (err) {
        return next(err);
      }
    },

    async verifyOrganization(req, res, next) {
      try {
        assertUuid(req.params.id, 'organization ID');
        const organization = await adminService.verifyOrganization(req.params.id, {
          verificationStatus: req.body.verificationStatus,
          note: req.body.note,
          adminUser: req.user,
          ipAddress: req.ip,
        });
        return res.status(200).json({ organization });
      } catch (err) {
        return next(err);
      }
    },

    async analytics(_req, res, next) {
      try {
        const analytics = await adminService.getAnalytics();
        return res.status(200).json({ analytics });
      } catch (err) {
        return next(err);
      }
    },
  };
}
