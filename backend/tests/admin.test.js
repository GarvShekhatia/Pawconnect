import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { ensureFirstAdmin } from '../src/config/adminSeed.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import { createAdminService } from '../src/services/adminService.js';
import { createAuthService } from '../src/services/authService.js';
import { signAccessToken } from '../src/utils/jwt.js';

function createAdminHarness() {
  const users = new Map();
  const animals = new Map();
  const reports = new Map();
  const auditLogs = [];
  const refreshTokens = new Map();
  const revokedJtis = new Set();

  const userRepo = {
    async findByEmail(email) {
      const target = email.trim().toLowerCase();
      for (const u of users.values()) if (u.email === target) return u;
      return null;
    },
    async findById(id) {
      return users.get(id) || null;
    },
    async create({ fullName, email, passwordHash, city, phone, role, verificationStatus }) {
      const u = {
        id: crypto.randomUUID(),
        full_name: fullName,
        email: email.trim().toLowerCase(),
        password_hash: passwordHash,
        city: city || null,
        phone: phone || null,
        role,
        verification_status: verificationStatus,
        volunteer_status: null,
        is_email_verified: true,
        account_status: 'ACTIVE',
        suspended_reason: null,
        suspended_at: null,
        token_version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      users.set(u.id, u);
      return u;
    },
  };

  const tokenRepo = {
    async createEmailVerificationToken() {},
    async createRefreshToken({ userId, tokenHash, expiresAt }) {
      refreshTokens.set(tokenHash, { user_id: userId, expires_at: expiresAt, revoked_at: null });
    },
    async revokeAccessToken({ jti }) {
      revokedJtis.add(jti);
    },
    async isAccessTokenRevoked(jti) {
      return revokedJtis.has(jti);
    },
  };

  const adminRepo = {
    async getDashboardCounts() {
      const allUsers = [...users.values()];
      const allAnimals = [...animals.values()];
      return {
        total_users: allUsers.length,
        suspended_users: allUsers.filter((u) => u.account_status === 'SUSPENDED').length,
        total_listings: allAnimals.filter((a) => !['ARCHIVED', 'REMOVED'].includes(a.status)).length,
        active_adoption_listings: allAnimals.filter((a) => a.listing_type === 'ADOPTION' && a.status === 'AVAILABLE').length,
        active_rescue_requests: allAnimals.filter((a) => a.listing_type === 'RESCUE' && a.status === 'AVAILABLE').length,
        completed_adoptions: allAnimals.filter((a) => a.status === 'ADOPTED').length,
        open_reports: [...reports.values()].filter((r) => r.status === 'OPEN').length,
      };
    },
    async listUsers() {
      const items = [...users.values()];
      return { items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 } };
    },
    async suspendUserWithAudit({ userId, reason, actorId, ipAddress }) {
      const u = users.get(userId);
      if (!u) return null;
      u.account_status = 'SUSPENDED';
      u.suspended_reason = reason;
      u.suspended_at = new Date().toISOString();
      u.token_version += 1;
      auditLogs.push({
        id: crypto.randomUUID(),
        actor_id: actorId,
        action: 'USER_SUSPEND',
        target_type: 'USER',
        target_id: userId,
        details: { reason },
        ip_address: ipAddress,
        created_at: new Date().toISOString(),
      });
      return u;
    },
    async unsuspendUserWithAudit({ userId, actorId, ipAddress }) {
      const u = users.get(userId);
      if (!u) return null;
      u.account_status = 'ACTIVE';
      u.suspended_reason = null;
      u.suspended_at = null;
      auditLogs.push({
        id: crypto.randomUUID(),
        actor_id: actorId,
        action: 'USER_UNSUSPEND',
        target_type: 'USER',
        target_id: userId,
        details: {},
        ip_address: ipAddress,
        created_at: new Date().toISOString(),
      });
      return u;
    },
    async listReports() {
      const items = [...reports.values()];
      return { items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 } };
    },
    async resolveReportWithAudit({ reportId, status, resolutionNotes, actorId, ipAddress }) {
      const r = reports.get(reportId);
      if (!r) return null;
      r.status = status;
      r.resolution_notes = resolutionNotes || null;
      r.reviewed_by = actorId;
      r.reviewed_at = new Date().toISOString();
      auditLogs.push({
        id: crypto.randomUUID(),
        actor_id: actorId,
        action: 'REPORT_RESOLVE',
        target_type: 'REPORT',
        target_id: reportId,
        details: { status, resolutionNotes },
        ip_address: ipAddress,
        created_at: new Date().toISOString(),
      });
      return r;
    },
    async removeListingWithAudit({ animalId, reason, actorId, ipAddress }) {
      const a = animals.get(animalId);
      if (!a) return null;
      a.status = 'REMOVED';
      auditLogs.push({
        id: crypto.randomUUID(),
        actor_id: actorId,
        action: 'LISTING_REMOVE',
        target_type: 'ANIMAL',
        target_id: animalId,
        details: { reason },
        ip_address: ipAddress,
        created_at: new Date().toISOString(),
      });
      return a;
    },
    async listAuditLogs() {
      const items = [...auditLogs].map((l) => {
        const actor = users.get(l.actor_id);
        return {
          ...l,
          actor_name: actor?.full_name || 'Admin',
          actor_email: actor?.email || 'admin@pawconnect.local',
        };
      });
      return { items, pagination: { page: 1, limit: 25, total: items.length, totalPages: 1 } };
    },
  };

  const authService = createAuthService({
    userRepo,
    tokenRepo,
    mailService: { async sendVerificationEmail() {} },
    runTransaction: async (fn) => fn({}),
  });
  const adminService = createAdminService(adminRepo);
  const { authenticateJwt } = createAuthMiddleware({ userRepo, tokenRepo });

  const app = createApp({
    authService,
    adminService,
    authMiddleware: authenticateJwt,
    authRateLimiter: (_req, _res, next) => next(),
  });

  function seedUser(role) {
    const id = crypto.randomUUID();
    const u = {
      id,
      full_name: `${role} Account`,
      email: `${role.toLowerCase()}@example.com`,
      password_hash: 'hash',
      role,
      verification_status: 'VERIFIED',
      is_email_verified: true,
      account_status: 'ACTIVE',
      token_version: 1,
      created_at: new Date().toISOString(),
    };
    users.set(id, u);
    const { token } = signAccessToken(u);
    return { user: u, token };
  }

  return { app, users, animals, reports, auditLogs, seedUser };
}

describe('Phase 2C Admin RBAC, Moderation, Audit Logs, and First-Admin Bootstrap', () => {
  it('returns 401 when unauthenticated and 403 for USER, VOLUNTEER, and ORGANIZATION on EVERY admin endpoint', async () => {
    const { app, seedUser } = createAdminHarness();
    const someId = crypto.randomUUID();

    const endpoints = [
      ['get', '/api/v1/admin/dashboard'],
      ['get', '/api/v1/admin/users'],
      ['patch', `/api/v1/admin/users/${someId}/suspend`, { reason: 'abuse' }],
      ['patch', `/api/v1/admin/users/${someId}/unsuspend`],
      ['get', '/api/v1/admin/reports'],
      ['patch', `/api/v1/admin/reports/${someId}`, { status: 'DISMISSED' }],
      ['delete', `/api/v1/admin/listings/${someId}`, { reason: 'spam' }],
      ['get', '/api/v1/admin/audit-logs'],
    ];

    for (const [method, path, body] of endpoints) {
      const unauth = await request(app)[method](path).send(body);
      expect(unauth.status).toBe(401);
    }

    for (const role of ['USER', 'VOLUNTEER', 'ORGANIZATION']) {
      const { token } = seedUser(role);
      for (const [method, path, body] of endpoints) {
        const res = await request(app)
          [method](path)
          .set('Authorization', `Bearer ${token}`)
          .send(body);
        expect(res.status).toBe(403);
      }
    }
  });

  it('allows ADMIN to inspect counts, suspend/unsuspend users, remove listings, resolve reports, and records audit logs', async () => {
    const { app, users, animals, reports, seedUser } = createAdminHarness();
    const { user: admin, token: adminToken } = seedUser('ADMIN');
    const { user: targetUser, token: targetToken } = seedUser('USER');

    const animalId = crypto.randomUUID();
    animals.set(animalId, {
      id: animalId,
      name: 'Rocky',
      species: 'DOG',
      listing_type: 'ADOPTION',
      status: 'AVAILABLE',
      created_by: targetUser.id,
    });

    const reportId = crypto.randomUUID();
    reports.set(reportId, {
      id: reportId,
      reporter_id: admin.id,
      target_type: 'LISTING',
      animal_id: animalId,
      reason: 'Suspicious',
      status: 'OPEN',
      reporter_name: admin.full_name,
      reporter_email: admin.email,
      animal_name: 'Rocky',
      animal_species: 'DOG',
      animal_listing_type: 'ADOPTION',
      animal_status: 'AVAILABLE',
      created_at: new Date().toISOString(),
    });

    const dash = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.counts.totalUsers).toBe(2);
    expect(dash.body.counts.openReports).toBe(1);

    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${targetUser.id}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Fraudulent posts' });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.user.accountStatus).toBe('SUSPENDED');

    // Suspended user's existing JWT must fail immediately
    const meBlocked = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${targetToken}`);
    expect(meBlocked.status).toBe(403);

    const unsuspendRes = await request(app)
      .patch(`/api/v1/admin/users/${targetUser.id}/unsuspend`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(unsuspendRes.status).toBe(200);
    expect(unsuspendRes.body.user.accountStatus).toBe('ACTIVE');

    const resolveRes = await request(app)
      .patch(`/api/v1/admin/reports/${reportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTION_TAKEN', resolutionNotes: 'Confirmed spam' });
    expect(resolveRes.status).toBe(200);

    const removeRes = await request(app)
      .delete(`/api/v1/admin/listings/${animalId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Violation of policy' });
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.listing.status).toBe('REMOVED');

    const logsRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.items.map((i) => i.action)).toEqual([
      'USER_SUSPEND',
      'USER_UNSUSPEND',
      'REPORT_RESOLVE',
      'LISTING_REMOVE',
    ]);

    users.get(targetUser.id).volunteer_status = 'VERIFIED';
    const listedUsers = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listedUsers.status).toBe(200);
    const foundTarget = listedUsers.body.items.find((u) => u.id === targetUser.id);
    expect(foundTarget.volunteerStatus).toBe('VERIFIED');
  });

  it('bootstraps the first admin idempotently from env config', async () => {
    const rows = [];
    const fakeDb = {
      async query(sql, params) {
        if (sql.includes("WHERE role = 'ADMIN'")) {
          const admins = rows.filter((r) => r.role === 'ADMIN');
          return { rowCount: admins.length, rows: admins };
        }
        if (sql.includes('WHERE email = $1')) {
          const found = rows.filter((r) => r.email === params[0]);
          return { rowCount: found.length, rows: found };
        }
        if (sql.startsWith('INSERT INTO users')) {
          rows.push({
            id: crypto.randomUUID(),
            full_name: params[0],
            email: params[1],
            password_hash: params[2],
            role: 'ADMIN',
          });
          return { rowCount: 1, rows: [] };
        }
        return { rowCount: 0, rows: [] };
      },
    };

    const first = await ensureFirstAdmin({
      db: fakeDb,
      adminConfig: { email: 'admin@pawconnect.local', password: 'ChangeMeAdmin123!', fullName: 'Admin' },
    });
    expect(first.created).toBe(true);
    expect(rows).toHaveLength(1);

    const second = await ensureFirstAdmin({
      db: fakeDb,
      adminConfig: { email: 'admin@pawconnect.local', password: 'ChangeMeAdmin123!', fullName: 'Admin' },
    });
    expect(second.created).toBe(false);
    expect(rows).toHaveLength(1);
  });
});
