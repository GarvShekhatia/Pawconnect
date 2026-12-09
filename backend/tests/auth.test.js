import crypto from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import { createAuthService } from '../src/services/authService.js';
import { createUserService } from '../src/services/userService.js';

function createInMemoryHarness() {
  const users = new Map();
  const verificationTokens = new Map();
  const refreshTokens = new Map();
  const revokedJtis = new Set();
  const sentEmails = [];

  const userRepo = {
    async findByEmail(email) {
      const target = email.trim().toLowerCase();
      for (const u of users.values()) {
        if (u.email === target) return u;
      }
      return null;
    },
    async findById(id) {
      return users.get(id) || null;
    },
    async create({ fullName, email, passwordHash, city, phone, role, verificationStatus }) {
      const user = {
        id: crypto.randomUUID(),
        full_name: fullName,
        email: email.trim().toLowerCase(),
        password_hash: passwordHash,
        phone: phone || null,
        profile_image_url: null,
        city: city || null,
        role,
        verification_status: verificationStatus,
        is_email_verified: false,
        email_verified_at: null,
        is_phone_verified: false,
        account_status: 'ACTIVE',
        token_version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      users.set(user.id, user);
      return user;
    },
    async updateProfile(id, { fullName, city, phone }) {
      const u = users.get(id);
      if (!u) return null;
      if (fullName !== undefined) u.full_name = fullName;
      if (city !== undefined) u.city = city;
      if (phone !== undefined) u.phone = phone;
      return u;
    },
    async updateProfileImage(id, imageUrl) {
      const u = users.get(id);
      if (!u) return null;
      u.profile_image_url = imageUrl;
      return u;
    },
    async markEmailVerified(userId) {
      const u = users.get(userId);
      if (!u) return null;
      u.is_email_verified = true;
      u.email_verified_at = new Date().toISOString();
      return u;
    },
  };

  const tokenRepo = {
    async createEmailVerificationToken({ userId, tokenHash, expiresAt }) {
      verificationTokens.set(tokenHash, {
        id: crypto.randomUUID(),
        user_id: userId,
        expires_at: expiresAt,
        consumed_at: null,
      });
    },
    async findValidEmailVerificationToken(tokenHash) {
      const rec = verificationTokens.get(tokenHash);
      if (!rec || rec.consumed_at || rec.expires_at <= new Date()) return null;
      return rec;
    },
    async consumeEmailVerificationToken(id) {
      for (const rec of verificationTokens.values()) {
        if (rec.id === id) rec.consumed_at = new Date();
      }
    },
    async createRefreshToken({ userId, tokenHash, expiresAt }) {
      refreshTokens.set(tokenHash, {
        id: crypto.randomUUID(),
        user_id: userId,
        expires_at: expiresAt,
        revoked_at: null,
      });
    },
    async findValidRefreshToken(tokenHash) {
      const rec = refreshTokens.get(tokenHash);
      if (!rec || rec.revoked_at || rec.expires_at <= new Date()) return null;
      return rec;
    },
    async revokeRefreshTokenByHash(tokenHash) {
      const rec = refreshTokens.get(tokenHash);
      if (rec) rec.revoked_at = new Date();
    },
    async revokeAccessToken({ jti }) {
      revokedJtis.add(jti);
    },
    async isAccessTokenRevoked(jti) {
      return revokedJtis.has(jti);
    },
  };

  const mailService = {
    async sendVerificationEmail(payload) {
      sentEmails.push(payload);
    },
  };

  const runTransaction = async (fn) => fn({});

  const authService = createAuthService({ userRepo, tokenRepo, mailService, runTransaction });
  const userService = createUserService({
    userRepo,
    uploadAvatar: async ({ ownerId, ext }) => ({
      objectKey: `avatars/${ownerId}/mock.${ext}`,
      url: `http://localhost:9000/pawconnect-media/avatars/${ownerId}/mock.${ext}`,
    }),
  });
  const { authenticateJwt, requireRole } = createAuthMiddleware({ userRepo, tokenRepo });

  const app = createApp({
    authService,
    userService,
    authMiddleware: authenticateJwt,
    authRateLimiter: (_req, _res, next) => next(),
  });

  return { app, users, sentEmails, authenticateJwt, requireRole };
}

describe('Phase 2A Auth, RBAC, and Profiles', () => {
  it('registers a user, hashes password with bcrypt, sends verification email, and verifies email', async () => {
    const { app, users, sentEmails } = createInMemoryHarness();

    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Aarav Sharma',
      email: 'Aarav@Example.com',
      password: 'Password123!',
      city: 'Jaipur',
      phone: '9876543210',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('aarav@example.com');
    expect(res.body.user.role).toBe('USER');
    expect(res.body.user.isEmailVerified).toBe(false);
    expect(res.body.accessToken).toBeTruthy();

    const stored = users.get(res.body.user.id);
    expect(stored.password_hash).not.toBe('Password123!');
    expect(stored.password_hash.startsWith('$2')).toBe(true);
    expect(sentEmails).toHaveLength(1);

    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: sentEmails[0].token });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.user.isEmailVerified).toBe(true);
  });

  it('prevents role escalation during public registration', async () => {
    const { app } = createInMemoryHarness();

    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Sneaky User',
      email: 'attacker@example.com',
      password: 'Password123!',
      role: 'ADMIN',
    });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/admin/i);
  });

  it('rejects wrong password on login with 401', async () => {
    const { app } = createInMemoryHarness();

    await request(app).post('/api/v1/auth/register').send({
      fullName: 'Test User',
      email: 'test@example.com',
      password: 'Password123!',
    });

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'test@example.com',
      password: 'WrongPassword!',
    });

    expect(badLogin.status).toBe(401);
  });

  it('rejects expired JWT access tokens with 401', async () => {
    const { app } = createInMemoryHarness();

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Token User',
      email: 'expired@example.com',
      password: 'Password123!',
    });

    const expiredToken = jwt.sign(
      {
        sub: reg.body.user.id,
        role: 'USER',
        tokenVersion: 1,
        jti: crypto.randomUUID(),
      },
      env.jwt.secret,
      { expiresIn: -10 }
    );

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(meRes.status).toBe(401);
    expect(meRes.body.message).toMatch(/expired/i);
  });

  it('revokes JWT immediately on logout', async () => {
    const { app } = createInMemoryHarness();

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Logout User',
      email: 'logout@example.com',
      password: 'Password123!',
    });

    const token = reg.body.accessToken;
    const before = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(before.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .send({ refreshToken: reg.body.refreshToken });
    expect(logoutRes.status).toBe(200);

    const after = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(after.status).toBe(401);
    expect(after.body.message).toMatch(/revoked/i);
  });

  it('blocks suspended users on both login and active JWT requests with 403', async () => {
    const { app, users } = createInMemoryHarness();

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Suspended User',
      email: 'suspended@example.com',
      password: 'Password123!',
    });

    const user = users.get(reg.body.user.id);
    user.account_status = 'SUSPENDED';

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${reg.body.accessToken}`);
    expect(meRes.status).toBe(403);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'suspended@example.com',
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(403);
  });

  it('enforces RBAC via requireRole middleware and prevents profile role mutation', async () => {
    const { app, users, authenticateJwt, requireRole } = createInMemoryHarness();

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Regular User',
      email: 'rbac@example.com',
      password: 'Password123!',
    });

    const rbacApp = express();
    rbacApp.get('/admin-check', authenticateJwt, requireRole('ADMIN'), (_req, res) => {
      res.json({ ok: true });
    });

    const forbidden = await request(rbacApp)
      .get('/admin-check')
      .set('Authorization', `Bearer ${reg.body.accessToken}`);
    expect(forbidden.status).toBe(403);

    users.get(reg.body.user.id).role = 'ADMIN';
    const allowed = await request(rbacApp)
      .get('/admin-check')
      .set('Authorization', `Bearer ${reg.body.accessToken}`);
    expect(allowed.status).toBe(200);

    const escalateProfile = await request(app)
      .put('/api/v1/users/me')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .send({ fullName: 'Updated', role: 'ADMIN' });
    expect(escalateProfile.status).toBe(400);
  });

  it('validates avatar magic bytes and hides private phone/email on public user profile', async () => {
    const { app } = createInMemoryHarness();

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Avatar User',
      email: 'avatar@example.com',
      password: 'Password123!',
      phone: '9998887776',
    });

    const spoofed = await request(app)
      .post('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .attach('avatar', Buffer.from('not really a png image at all'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(spoofed.status).toBe(400);

    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const validUpload = await request(app)
      .post('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .attach('avatar', validPng, {
        filename: 'avatar.png',
        contentType: 'image/png',
      });
    expect(validUpload.status).toBe(200);
    expect(validUpload.body.user.profileImageUrl).toContain('/api/v1/media/avatars/');

    const pub = await request(app).get(`/api/v1/users/${reg.body.user.id}`);
    expect(pub.status).toBe(200);
    expect(pub.body.user.fullName).toBe('Avatar User');
    expect(pub.body.user.email).toBeUndefined();
    expect(pub.body.user.phone).toBeUndefined();
  });

  it('enforces rate limiting on auth endpoints with 429', async () => {
    const { users } = createInMemoryHarness();
    const tightLimiter = rateLimit({
      windowMs: 60 * 1000,
      max: 2,
      standardHeaders: true,
      legacyHeaders: false,
      message: { status: 429, error: 'Too Many Requests', message: 'Rate limit exceeded' },
    });
    const app = createApp({ authRateLimiter: tightLimiter });

    expect(users.size).toBe(0);
    const r1 = await request(app).post('/api/v1/auth/login').send({ email: 'a@b.com', password: '1' });
    const r2 = await request(app).post('/api/v1/auth/login').send({ email: 'a@b.com', password: '1' });
    const r3 = await request(app).post('/api/v1/auth/login').send({ email: 'a@b.com', password: '1' });

    expect(r1.status).not.toBe(429);
    expect(r2.status).not.toBe(429);
    expect(r3.status).toBe(429);
  });
});
