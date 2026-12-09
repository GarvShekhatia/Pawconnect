import crypto from 'node:crypto';
import http from 'node:http';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { attachSocketServer } from '../src/realtime/socketServer.js';
import { signAccessToken } from '../src/utils/jwt.js';

function waitForEvent(socket, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${eventName}`)), timeoutMs);
    socket.once(eventName, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe('Phase 6 Messaging, Socket.IO Real-Time, Blocking & Organizations (Real PostgreSQL)', () => {
  it('enforces conversation membership, Socket.IO auth & real-time events, user blocking, and organization verification', async () => {
    const app = createApp({ authRateLimiter: (_req, _res, next) => next() });
    const httpServer = http.createServer(app);
    const ioServer = attachSocketServer(httpServer);

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const port = httpServer.address().port;
    const wsUrl = `http://127.0.0.1:${port}`;

    const createdUserIds = [];
    const createdOrgIds = [];
    const socketsToClose = [];

    const createTestUser = async (name, role = 'USER', accountStatus = 'ACTIVE') => {
      const email = `p6-${crypto.randomUUID().slice(0, 8)}@example.com`;
      const res = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role, city, is_email_verified, account_status)
         VALUES ($1, $2, 'hash', $3, 'Jaipur', TRUE, $4)
         RETURNING id, full_name, email, role, account_status, token_version`,
        [name, email, role, accountStatus]
      );
      const user = res.rows[0];
      createdUserIds.push(user.id);
      return { user, token: signAccessToken(user).token };
    };

    try {
      const admin = await createTestUser('P6 Admin', 'ADMIN');
      const alice = await createTestUser('Alice');
      const bob = await createTestUser('Bob');
      const outsider = await createTestUser('Outsider');
      const suspended = await createTestUser('Suspended', 'USER', 'SUSPENDED');

      // 1. Canonical 1-to-1 conversation
      const c1 = await request(app)
        .post('/api/v1/conversations')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ recipientId: bob.user.id });
      expect(c1.status).toBe(200);
      const convId = c1.body.conversation.id;

      const c2 = await request(app)
        .post('/api/v1/conversations')
        .set('Authorization', `Bearer ${bob.token}`)
        .send({ recipientId: alice.user.id });
      expect(c2.status).toBe(200);
      expect(c2.body.conversation.id).toBe(convId);

      // Outsider blocked from REST message history & send
      const outsiderMsgs = await request(app)
        .get(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${outsider.token}`);
      expect(outsiderMsgs.status).toBe(403);

      // 2. Socket.IO handshake auth rejects unauthenticated and suspended users
      await expect(
        new Promise((resolve, reject) => {
          const bad = createSocketClient(wsUrl, { auth: { token: 'invalid' }, transports: ['websocket'] });
          socketsToClose.push(bad);
          bad.on('connect', () => resolve('connected'));
          bad.on('connect_error', (e) => reject(e));
        })
      ).rejects.toThrow();

      await expect(
        new Promise((resolve, reject) => {
          const susp = createSocketClient(wsUrl, {
            auth: { token: suspended.token },
            transports: ['websocket'],
          });
          socketsToClose.push(susp);
          susp.on('connect', () => resolve('connected'));
          susp.on('connect_error', (e) => reject(e));
        })
      ).rejects.toThrow(/suspended/i);

      // Connect Alice, Bob, Outsider via Socket.IO
      const connectAuthed = (token) =>
        new Promise((resolve, reject) => {
          const s = createSocketClient(wsUrl, { auth: { token }, transports: ['websocket'] });
          socketsToClose.push(s);
          s.on('connect', () => resolve(s));
          s.on('connect_error', reject);
        });

      const [sockAlice, sockBob, sockOut] = await Promise.all([
        connectAuthed(alice.token),
        connectAuthed(bob.token),
        connectAuthed(outsider.token),
      ]);

      // Outsider cannot join conversation room
      const outJoin = await new Promise((resolve) =>
        sockOut.emit('conversation:join', { conversationId: convId }, resolve)
      );
      expect(outJoin.ok).toBe(false);

      // Alice & Bob join room; Alice sends message via Socket.IO -> Bob receives both message:new & notification:new
      await new Promise((resolve) =>
        sockAlice.emit('conversation:join', { conversationId: convId }, resolve)
      );
      await new Promise((resolve) =>
        sockBob.emit('conversation:join', { conversationId: convId }, resolve)
      );

      const msgWait = waitForEvent(sockBob, 'message:new');
      const notifWait = waitForEvent(sockBob, 'notification:new');

      const sendAck = await new Promise((resolve) =>
        sockAlice.emit(
          'message:send',
          { conversationId: convId, content: 'Hi Bob, is Buddy still available?' },
          resolve
        )
      );
      expect(sendAck.ok).toBe(true);

      const [receivedMsg, receivedNotif] = await Promise.all([msgWait, notifWait]);
      expect(receivedMsg.content).toBe('Hi Bob, is Buddy still available?');
      expect(receivedNotif.notificationType).toBe('MESSAGE_NEW');

      // 3. Blocking prevents both REST and Socket.IO messaging until unblocked
      const blockRes = await request(app)
        .post(`/api/v1/users/${alice.user.id}/block`)
        .set('Authorization', `Bearer ${bob.token}`)
        .send({ reason: 'Spam messages' });
      expect(blockRes.status).toBe(200);

      const blockedRestSend = await request(app)
        .post(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ content: 'Blocked check' });
      expect(blockedRestSend.status).toBe(403);

      const blockedSockAck = await new Promise((resolve) =>
        sockAlice.emit(
          'message:send',
          { conversationId: convId, content: 'Blocked socket check' },
          resolve
        )
      );
      expect(blockedSockAck.ok).toBe(false);

      const reportUserRes = await request(app)
        .post(`/api/v1/users/${alice.user.id}/report`)
        .set('Authorization', `Bearer ${bob.token}`)
        .send({ reason: 'Harassment', messageId: receivedMsg.id });
      expect(reportUserRes.status).toBe(201);

      const unblockRes = await request(app)
        .delete(`/api/v1/users/${alice.user.id}/block`)
        .set('Authorization', `Bearer ${bob.token}`);
      expect(unblockRes.status).toBe(200);

      const restSendAfterUnblock = await request(app)
        .post(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ content: 'Thanks!' });
      expect(restSendAfterUnblock.status).toBe(201);

      // 4. Organization registration, membership & admin verification
      const orgRes = await request(app)
        .post('/api/v1/organizations')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({
          name: 'Pink City Paws Shelter',
          description: 'Rescue and vaccination shelter in Jaipur.',
          contactEmail: 'contact@pinkcitypaws.local',
          city: 'Jaipur',
          registrationNumber: 'NGO-RJ-2026-09',
        });
      expect(orgRes.status).toBe(201);
      const orgId = orgRes.body.organization.id;
      createdOrgIds.push(orgId);
      expect(orgRes.body.organization.verificationStatus).toBe('PENDING');

      const addMem = await request(app)
        .post(`/api/v1/organizations/${orgId}/members`)
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ userId: bob.user.id, memberRole: 'VOLUNTEER' });
      expect(addMem.status).toBe(201);
      expect(addMem.body.items).toHaveLength(2);

      const nonAdminVerify = await request(app)
        .patch(`/api/v1/admin/organizations/${orgId}/verify`)
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ verificationStatus: 'VERIFIED' });
      expect(nonAdminVerify.status).toBe(403);

      const adminVerify = await request(app)
        .patch(`/api/v1/admin/organizations/${orgId}/verify`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ verificationStatus: 'VERIFIED', note: 'NGO certificate checked' });
      expect(adminVerify.status).toBe(200);
      expect(adminVerify.body.organization.verificationStatus).toBe('VERIFIED');
    } finally {
      for (const s of socketsToClose) {
        s.disconnect();
      }
      await new Promise((resolve) => ioServer.close(() => httpServer.close(resolve)));
      for (const oId of createdOrgIds) {
        await pool.query('DELETE FROM organizations WHERE id = $1', [oId]).catch(() => {});
      }
      for (const uId of createdUserIds) {
        await pool.query('DELETE FROM reports WHERE reporter_id = $1 OR reported_user_id = $1', [uId]).catch(() => {});
        await pool.query('DELETE FROM audit_logs WHERE actor_id = $1 OR target_id = $1', [uId]).catch(() => {});
        await pool.query('DELETE FROM notifications WHERE user_id = $1', [uId]).catch(() => {});
        await pool.query('DELETE FROM users WHERE id = $1', [uId]).catch(() => {});
      }
    }
  });

  it('returns the other participant from starter, recipient, and reused listing requests, updates list preview & order by latest message, and clears notifications when read', async () => {
    const app = createApp({ authRateLimiter: (_req, _res, next) => next() });
    const httpServer = http.createServer(app);
    const ioServer = attachSocketServer(httpServer);
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = httpServer.address();
    const wsUrl = `http://127.0.0.1:${port}`;

    const createdUserIds = [];
    const createdAnimalIds = [];
    const socketsToClose = [];

    const createTestUser = async (name) => {
      const email = `msg-preview-${crypto.randomUUID().slice(0, 8)}@example.com`;
      const res = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role, city, is_email_verified)
         VALUES ($1, $2, 'hash', 'USER', 'Jaipur', TRUE)
         RETURNING id, full_name, email, role, account_status, token_version`,
        [name, email]
      );
      const user = res.rows[0];
      createdUserIds.push(user.id);
      return { user, token: signAccessToken(user).token };
    };

    try {
      const garv = await createTestUser('Garv Owner');
      const dimpy = await createTestUser('Dimpy Finder');
      const thirdUser = await createTestUser('Third Person');

      const animalRes = await pool.query(
        `INSERT INTO animals (
           name, species, description, exact_location, public_location,
           area_label, listing_type, status, created_by
         )
         VALUES (
           'dogesh-test', 'DOG', 'Friendly dog near Malviya Nagar Jaipur.',
           ST_SetSRID(ST_MakePoint(75.81, 26.85), 4326)::geography,
           ST_SetSRID(ST_MakePoint(75.81, 26.85), 4326)::geography,
           'Malviya Nagar, Jaipur', 'FOUND', 'AVAILABLE', $1
         )
         RETURNING id`,
        [garv.user.id]
      );
      const animalId = animalRes.rows[0].id;
      createdAnimalIds.push(animalId);

      // Opening the same listing "Message" button twice reuses the same conversation
      const start1 = await request(app)
        .post('/api/v1/conversations')
        .set('Authorization', `Bearer ${dimpy.token}`)
        .send({ recipientId: garv.user.id, animalId });
      expect(start1.status).toBe(200);
      expect(start1.body.conversation.peer.id).toBe(garv.user.id);

      const start2 = await request(app)
        .post('/api/v1/conversations')
        .set('Authorization', `Bearer ${dimpy.token}`)
        .send({ recipientId: garv.user.id, animalId });
      expect(start2.status).toBe(200);
      expect(start2.body.conversation.id).toBe(start1.body.conversation.id);
      const convId = start1.body.conversation.id;

      // Connect Garv socket WITHOUT joining conversation room -> still gets live message:new via user:${garvId}
      const garvSocket = await new Promise((resolve, reject) => {
        const s = createSocketClient(wsUrl, { auth: { token: garv.token }, transports: ['websocket'] });
        socketsToClose.push(s);
        s.on('connect', () => resolve(s));
        s.on('connect_error', reject);
      });
      const liveReceived = [];
      garvSocket.on('message:new', (msg) => liveReceived.push(msg));

      // Dimpy sends two messages: preview must reflect the latest one ("how can i help you")
      await request(app)
        .post(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${dimpy.token}`)
        .send({ content: 'hello', messageType: 'TEXT' });
      const msg2 = await request(app)
        .post(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${dimpy.token}`)
        .send({ content: 'how can i help you', messageType: 'TEXT' });
      expect(msg2.status).toBe(201);

      await new Promise((r) => setTimeout(r, 100));
      expect(liveReceived.some((m) => m.content === 'how can i help you')).toBe(true);

      // Start an older/newer separate conversation with thirdUser for Garv to verify sort order
      const otherConv = await request(app)
        .post('/api/v1/conversations')
        .set('Authorization', `Bearer ${thirdUser.token}`)
        .send({ recipientId: garv.user.id });
      await request(app)
        .post(`/api/v1/conversations/${otherConv.body.conversation.id}/messages`)
        .set('Authorization', `Bearer ${thirdUser.token}`)
        .send({ content: 'newest external ping', messageType: 'TEXT' });

      // Garv lists conversations -> sees Dimpy (NEVER Garv) and latest previews sorted descending
      const garvList = await request(app)
        .get('/api/v1/conversations')
        .set('Authorization', `Bearer ${garv.token}`);
      expect(garvList.status).toBe(200);
      expect(garvList.body.items[0].id).toBe(otherConv.body.conversation.id);
      expect(garvList.body.items[0].peer.id).toBe(thirdUser.user.id);
      const dogeshConvInGarv = garvList.body.items.find((c) => c.id === convId);
      expect(dogeshConvInGarv.peer.id).toBe(dimpy.user.id);
      expect(dogeshConvInGarv.peer.fullName).toBe('Dimpy Finder');
      expect(dogeshConvInGarv.lastMessageContent).toBe('how can i help you');
      expect(dogeshConvInGarv.unreadCount).toBe(2);

      // Dimpy lists conversations -> sees Garv Owner and latest preview "how can i help you"
      const dimpyList = await request(app)
        .get('/api/v1/conversations')
        .set('Authorization', `Bearer ${dimpy.token}`);
      expect(dimpyList.body.items[0].peer.id).toBe(garv.user.id);
      expect(dimpyList.body.items[0].lastMessageContent).toBe('how can i help you');

      // Reading the conversation clears unread count AND clears CONVERSATION notifications
      const notifBefore = await request(app)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${garv.token}`);
      expect(notifBefore.body.unreadCount).toBeGreaterThanOrEqual(2);

      await request(app)
        .get(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${garv.token}`);

      const garvListAfterRead = await request(app)
        .get('/api/v1/conversations')
        .set('Authorization', `Bearer ${garv.token}`);
      expect(garvListAfterRead.body.items.find((c) => c.id === convId).unreadCount).toBe(0);

      const notifAfterRead = await request(app)
        .get('/api/v1/notifications?unreadOnly=true')
        .set('Authorization', `Bearer ${garv.token}`);
      expect(
        notifAfterRead.body.items.some((n) => n.relatedEntityId === convId && !n.isRead)
      ).toBe(false);

      // Third user cannot read or post into Garv<->Dimpy conversation
      const outsiderSend = await request(app)
        .post(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${thirdUser.token}`)
        .send({ content: 'Intruder', messageType: 'TEXT' });
      expect(outsiderSend.status).toBe(403);
    } finally {
      for (const s of socketsToClose) s.disconnect();
      await new Promise((resolve) => ioServer.close(() => httpServer.close(resolve)));
      for (const aId of createdAnimalIds) {
        await pool.query('DELETE FROM animals WHERE id = $1', [aId]).catch(() => {});
      }
      for (const uId of createdUserIds) {
        await pool.query('DELETE FROM notifications WHERE user_id = $1', [uId]).catch(() => {});
        await pool.query('DELETE FROM users WHERE id = $1', [uId]).catch(() => {});
      }
    }
  });
});
