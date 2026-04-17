import type { Server as HttpServer } from 'http';

import { verifyJwt } from '@/common/utils/jwtUtils';
import { AppDataSource } from '@/config/data-source';
import { BoardMembers } from '@/common/entities/board-member.entity';
import { Server, type Socket } from 'socket.io';

interface JwtPayload {
  userId: string;
  email?: string;
}

interface SocketData {
  userId?: string;
  email?: string;
}

const getSocketData = (socket: Socket): SocketData => socket.data as SocketData;

let io: Server | null = null;

const getBoardRoom = (boardId: string) => `board:${boardId}`;
const getUserRoom = (userId: string) => `user:${userId}`;

const extractToken = (socket: Socket) => {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.trim();
  }

  const queryToken = socket.handshake.query?.token;
  if (typeof queryToken === 'string' && queryToken.trim()) {
    return queryToken.trim();
  }

  const authHeader = socket.handshake.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length);
  }

  return null;
};

const canJoinBoard = async (boardId: string, userId: string) => {
  if (!AppDataSource.isInitialized) {
    return false;
  }

  const boardMemberRepository = AppDataSource.getRepository(BoardMembers);
  const member = await boardMemberRepository.findOne({
    where: { boardId, userId },
    select: { id: true },
  });

  return Boolean(member);
};

const handleSocketConnection = (socket: Socket) => {
  const socketData = getSocketData(socket);
  const userId = socketData.userId;
  if (!userId) {
    socket.disconnect(true);
    return;
  }

  socket.join(getUserRoom(userId));

  socket.on('board:join', async ({ boardId }: { boardId?: string }) => {
    if (!boardId) {
      socket.emit('board:error', { message: 'boardId is required' });
      return;
    }

    try {
      const allowed = await canJoinBoard(boardId, userId);
      if (!allowed) {
        socket.emit('board:error', {
          boardId,
          message: 'Forbidden: cannot join this board',
        });
        return;
      }

      socket.join(getBoardRoom(boardId));
      socket.emit('board:joined', { boardId });
    } catch (error) {
      socket.emit('board:error', {
        boardId,
        message: (error as Error).message || 'Failed to join board room',
      });
    }
  });

  socket.on('board:leave', ({ boardId }: { boardId?: string }) => {
    if (!boardId) {
      return;
    }

    socket.leave(getBoardRoom(boardId));
    socket.emit('board:left', { boardId });
  });
};

export const initSocketServer = (server: HttpServer) => {
  if (io) {
    return io;
  }

  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = extractToken(socket);
    if (!token) {
      next(new Error('Unauthorized: missing token'));
      return;
    }

    try {
      const decoded = verifyJwt(token) as JwtPayload;
      if (!decoded?.userId) {
        next(new Error('Unauthorized: invalid token payload'));
        return;
      }

      const socketData = getSocketData(socket);
      socketData.userId = decoded.userId;
      socketData.email = decoded.email;
      next();
    } catch {
      next(new Error('Unauthorized: invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    handleSocketConnection(socket);
  });

  return io;
};

export const getSocketServer = () => io;

export const emitToBoard = (
  boardId: string,
  eventName: string,
  payload: Record<string, unknown>
) => {
  if (!io) {
    return;
  }

  io.to(getBoardRoom(boardId)).emit(eventName, payload);
};

export const emitToUser = (
  userId: string,
  eventName: string,
  payload: Record<string, unknown>
) => {
  if (!io) {
    return;
  }

  io.to(getUserRoom(userId)).emit(eventName, payload);
};

export const emitToUsers = (
  userIds: string[],
  eventName: string,
  payload: Record<string, unknown>
) => {
  if (!io) {
    return;
  }

  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  uniqueIds.forEach((userId) => {
    emitToUser(userId, eventName, payload);
  });
};
