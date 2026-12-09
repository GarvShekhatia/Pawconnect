import { io } from 'socket.io-client';
import { getStoredTokens } from './client.js';

let socketInstance = null;
let socketToken = null;

function resolveSocketBaseUrl() {
  const apiBase = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api/v1';
  return apiBase.replace(/\/api\/v1\/?$/, '');
}

export function getRealtimeSocket() {
  const { accessToken } = getStoredTokens();
  if (!accessToken) {
    if (socketInstance) {
      socketInstance.disconnect();
      socketInstance = null;
      socketToken = null;
    }
    return null;
  }

  if (socketInstance && socketToken === accessToken) {
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
  }

  socketToken = accessToken;
  socketInstance = io(resolveSocketBaseUrl(), {
    auth: { token: accessToken },
    autoConnect: true,
    transports: ['websocket', 'polling'],
  });
  return socketInstance;
}

export function disconnectRealtimeSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    socketToken = null;
  }
}
