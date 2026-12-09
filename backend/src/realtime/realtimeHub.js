let ioInstance = null;

export function setRealtimeIo(io) {
  ioInstance = io || null;
}

export function getRealtimeIo() {
  return ioInstance;
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}

export function emitToConversation(conversationId, event, payload) {
  if (!ioInstance || !conversationId) return;
  ioInstance.to(`conversation:${conversationId}`).emit(event, payload);
}

export function emitToRooms(rooms = [], event, payload) {
  if (!ioInstance || !Array.isArray(rooms)) return;
  const targets = Array.from(new Set(rooms.filter(Boolean)));
  if (targets.length === 0) return;
  ioInstance.to(targets).emit(event, payload);
}
