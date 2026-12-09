import { Server } from 'socket.io';
import { z } from 'zod';
import { env } from '../config/env.js';
import { resolveUserFromToken } from '../middleware/auth.js';
import { defaultMessagingService } from '../services/messagingService.js';
import { setRealtimeIo } from './realtimeHub.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const socketSendSchema = z
  .object({
    conversationId: z.string().uuid(),
    content: z.string().trim().max(2000).optional(),
    attachmentUrl: z.string().url().optional(),
    messageType: z.enum(['TEXT', 'IMAGE']).default('TEXT'),
  })
  .refine((v) => Boolean(v.content?.trim() || v.attachmentUrl), {
    message: 'Message content or attachmentUrl is required',
  });

export function attachSocketServer(
  httpServer,
  {
    tokenResolver = resolveUserFromToken,
    messagingService = defaultMessagingService,
  } = {}
) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.corsAllowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
      const { user, auth } = await tokenResolver(token);
      socket.user = user;
      socket.auth = auth;
      return next();
    } catch (err) {
      return next(new Error(err.message || 'Authentication required'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user.id;
    socket.join(`user:${userId}`);

    socket.on('conversation:join', async ({ conversationId } = {}, ack) => {
      try {
        if (!UUID_REGEX.test(conversationId || '')) {
          throw new Error('Invalid conversationId');
        }
        await messagingService.assertCanJoinConversation(conversationId, userId);
        await socket.join(`conversation:${conversationId}`);
        if (typeof ack === 'function') ack({ ok: true, conversationId });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    socket.on('message:send', async (payload = {}, ack) => {
      try {
        const parsed = socketSendSchema.parse(payload);
        const message = await messagingService.sendMessage(
          parsed.conversationId,
          {
            content: parsed.content,
            attachmentUrl: parsed.attachmentUrl,
            messageType: parsed.messageType,
          },
          socket.user
        );
        if (typeof ack === 'function') ack({ ok: true, message });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });
  });

  setRealtimeIo(io);
  return io;
}
