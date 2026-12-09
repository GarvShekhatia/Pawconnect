import { AppError } from '../middleware/errorHandler.js';
import { emitToRooms } from '../realtime/realtimeHub.js';
import { defaultMessagingRepository } from '../repositories/messagingRepository.js';
import { defaultUserRepository } from '../repositories/userRepository.js';
import { defaultNotificationService } from './notificationService.js';

export function toConversationDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    animalId: row.animal_id || null,
    animalName: row.animal_name || null,
    animalSpecies: row.animal_species || null,
    unreadCount: Number(row.unread_count || 0),
    lastMessageContent: row.last_message_content || null,
    lastMessageType: row.last_message_type || null,
    lastMessageAt: row.last_message_at || null,
    peer: {
      id: row.peer_id,
      fullName: row.peer_name,
      city: row.peer_city || null,
      verificationStatus: row.peer_verification_status || null,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toMessageDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    senderName: row.sender_name,
    content: row.content || null,
    attachmentUrl: row.attachment_url || null,
    messageType: row.message_type,
    readAt: row.read_at || null,
    createdAt: row.created_at,
  };
}

export function createMessagingService({
  messagingRepo = defaultMessagingRepository,
  userRepo = defaultUserRepository,
  notificationService = defaultNotificationService,
} = {}) {
  return {
    async startOrGetConversation({ recipientId, animalId }, currentUser) {
      if (recipientId === currentUser.id) {
        throw new AppError(400, 'You cannot start a conversation with yourself');
      }
      const recipient = await userRepo.findById(recipientId);
      if (!recipient || recipient.account_status === 'SUSPENDED') {
        throw new AppError(404, 'Recipient user not found');
      }

      const blocked = await messagingRepo.isBlockedEitherWay(currentUser.id, recipientId);
      if (blocked) {
        throw new AppError(
          403,
          'Messaging is unavailable because one of the users has blocked the other'
        );
      }

      const conv = await messagingRepo.getOrCreateConversation({
        userA: currentUser.id,
        userB: recipientId,
        animalId,
      });
      return toConversationDto(conv);
    },

    async listConversations(currentUser) {
      const rows = await messagingRepo.listConversationsForUser(currentUser.id);
      return rows.map(toConversationDto);
    },

    async assertCanJoinConversation(conversationId, userId) {
      const participants = await messagingRepo.getConversationParticipants(conversationId);
      if (participants.length === 0) {
        throw new AppError(404, 'Conversation not found');
      }
      if (!participants.includes(userId)) {
        throw new AppError(403, 'You are not a participant of this conversation');
      }
      const peerId = participants.find((id) => id !== userId);
      return { peerId };
    },

    async getMessages(conversationId, currentUser, query) {
      await this.assertCanJoinConversation(conversationId, currentUser.id);
      const res = await messagingRepo.getMessagesAndMarkRead(
        conversationId,
        currentUser.id,
        query
      );
      await notificationService
        .markRelatedAsRead?.({
          userId: currentUser.id,
          relatedEntityType: 'CONVERSATION',
          relatedEntityId: conversationId,
        })
        .catch(() => {});
      return {
        items: res.items.map(toMessageDto),
        pagination: res.pagination,
      };
    },

    async sendMessage(conversationId, payload, currentUser) {
      const { peerId } = await this.assertCanJoinConversation(conversationId, currentUser.id);
      if (peerId) {
        const blocked = await messagingRepo.isBlockedEitherWay(currentUser.id, peerId);
        if (blocked) {
          throw new AppError(
            403,
            'Cannot send messages while a block exists between participants'
          );
        }
      }

      const message = await messagingRepo.createMessage({
        conversationId,
        senderId: currentUser.id,
        content: payload.content,
        attachmentUrl: payload.attachmentUrl,
        messageType: payload.messageType || 'TEXT',
      });
      const dto = toMessageDto(message);

      emitToRooms(
        [
          `conversation:${conversationId}`,
          peerId ? `user:${peerId}` : null,
          `user:${currentUser.id}`,
        ],
        'message:new',
        dto
      );

      if (peerId) {
        await notificationService
          .notifyUser({
            userId: peerId,
            title: `New Message from ${currentUser.full_name}`,
            message: payload.content ? payload.content.slice(0, 120) : 'Sent an image attachment',
            notificationType: 'MESSAGE_NEW',
            relatedEntityType: 'CONVERSATION',
            relatedEntityId: conversationId,
          })
          .catch(() => {});
      }

      return dto;
    },

    async markRead(conversationId, currentUser) {
      await this.assertCanJoinConversation(conversationId, currentUser.id);
      const result = await messagingRepo.markConversationRead(conversationId, currentUser.id);
      await notificationService
        .markRelatedAsRead?.({
          userId: currentUser.id,
          relatedEntityType: 'CONVERSATION',
          relatedEntityId: conversationId,
        })
        .catch(() => {});
      return result;
    },

    async blockUser(targetUserId, reason, currentUser) {
      if (targetUserId === currentUser.id) {
        throw new AppError(400, 'You cannot block yourself');
      }
      const target = await userRepo.findById(targetUserId);
      if (!target) {
        throw new AppError(404, 'User not found');
      }
      return messagingRepo.blockUser({
        blockerId: currentUser.id,
        blockedId: targetUserId,
        reason,
      });
    },

    async unblockUser(targetUserId, currentUser) {
      return messagingRepo.unblockUser({
        blockerId: currentUser.id,
        blockedId: targetUserId,
      });
    },

    async listBlocked(currentUser) {
      const rows = await messagingRepo.listBlockedUsers(currentUser.id);
      return rows.map((r) => ({
        id: r.id,
        blockedId: r.blocked_id,
        fullName: r.full_name,
        city: r.city || null,
        reason: r.reason || null,
        createdAt: r.created_at,
      }));
    },

    async reportUser(targetUserId, payload, currentUser) {
      if (targetUserId === currentUser.id) {
        throw new AppError(400, 'You cannot report yourself');
      }
      const target = await userRepo.findById(targetUserId);
      if (!target) {
        throw new AppError(404, 'User not found');
      }
      return messagingRepo.createUserOrMessageReport({
        reporterId: currentUser.id,
        targetType: payload.messageId ? 'MESSAGE' : 'USER',
        reportedUserId: targetUserId,
        messageId: payload.messageId || null,
        reason: payload.reason,
        description: payload.description,
      });
    },
  };
}

export const defaultMessagingService = createMessagingService();
