import { io, type Socket } from 'socket.io-client';

import { tokenStorage } from '@/shared/utils/tokenStorage';

let realtimeSocket: Socket | null = null;
let currentToken: string | null = null;

const resolveBackendUrl = () => {
  return (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
};

export const getRealtimeSocket = (): Socket | null => {
  const accessToken = tokenStorage.getAccessToken();
  if (!accessToken) {
    return null;
  }

  if (realtimeSocket && currentToken === accessToken) {
    if (!realtimeSocket.connected) {
      realtimeSocket.connect();
    }
    return realtimeSocket;
  }

  if (realtimeSocket) {
    realtimeSocket.disconnect();
    realtimeSocket = null;
  }

  currentToken = accessToken;
  realtimeSocket = io(resolveBackendUrl(), {
    autoConnect: true,
    transports: ['websocket'],
    withCredentials: true,
    auth: {
      token: accessToken,
    },
  });

  return realtimeSocket;
};

export const disconnectRealtimeSocket = () => {
  if (!realtimeSocket) {
    return;
  }

  realtimeSocket.disconnect();
  realtimeSocket = null;
  currentToken = null;
};
