import { AppError } from '../middleware/errorHandler.js';
import { defaultMessagingService } from '../services/messagingService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(id, label = 'ID') {
  if (!UUID_REGEX.test(id)) {
    throw new AppError(400, `Invalid ${label} format`);
  }
}

export function createMessagingController(messagingService = defaultMessagingService) {
  return {
    async startConversation(req, res, next) {
      try {
        const conversation = await messagingService.startOrGetConversation(req.body, req.user);
        return res.status(200).json({ conversation });
      } catch (err) {
        return next(err);
      }
    },

    async listConversations(req, res, next) {
      try {
        const items = await messagingService.listConversations(req.user);
        return res.status(200).json({ items });
      } catch (err) {
        return next(err);
      }
    },

    async listMessages(req, res, next) {
      try {
        assertUuid(req.params.id, 'conversation ID');
        const result = await messagingService.getMessages(req.params.id, req.user, {
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 50,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async sendMessage(req, res, next) {
      try {
        assertUuid(req.params.id, 'conversation ID');
        const message = await messagingService.sendMessage(req.params.id, req.body, req.user);
        return res.status(201).json({ message });
      } catch (err) {
        return next(err);
      }
    },

    async markRead(req, res, next) {
      try {
        assertUuid(req.params.id, 'conversation ID');
        const result = await messagingService.markRead(req.params.id, req.user);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async blockUser(req, res, next) {
      try {
        assertUuid(req.params.id, 'user ID');
        const result = await messagingService.blockUser(req.params.id, req.body?.reason, req.user);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async unblockUser(req, res, next) {
      try {
        assertUuid(req.params.id, 'user ID');
        const result = await messagingService.unblockUser(req.params.id, req.user);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async listBlocked(req, res, next) {
      try {
        const items = await messagingService.listBlocked(req.user);
        return res.status(200).json({ items });
      } catch (err) {
        return next(err);
      }
    },

    async reportUser(req, res, next) {
      try {
        assertUuid(req.params.id, 'user ID');
        const report = await messagingService.reportUser(req.params.id, req.body, req.user);
        return res.status(201).json({ report });
      } catch (err) {
        return next(err);
      }
    },
  };
}
