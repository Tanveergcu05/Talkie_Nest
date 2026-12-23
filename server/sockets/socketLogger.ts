import { Socket } from 'socket.io';
import { logger } from '../logging/logger.js';
import { sanitizeError } from '../logging/sanitize.js';
import { captureException } from '../logging/sentry.js';
import { AuthUser } from '../middleware/auth.js';

interface AuthedSocket extends Socket {
  user?: AuthUser;
  /** Last focused room (compat) */
  roomId?: string;
}

export function socketLog(socket: AuthedSocket) {
  return logger.child({
    socketId: socket.id,
    userId: socket.user?.id,
    roomId: socket.roomId,
  });
}

export function logSocketAuthFailure(socket: AuthedSocket, reason: string): void {
  socketLog(socket).warn({ reason }, 'Socket auth rejected');
}

export function logSocketError(socket: AuthedSocket, err: unknown, event?: string): void {
  const log = socketLog(socket);
  log.error({
    err: sanitizeError(err),
    event,
  }, 'Socket handler error');
  captureException(err, {
    socketId: socket.id,
    userId: socket.user?.id,
    event,
  });
}

/** Wrap async socket event handlers with structured error logging. */
export function safeSocketHandler(
  socket: AuthedSocket,
  event: string,
  handler: (...args: unknown[]) => Promise<void> | void,
): (...args: unknown[]) => void {
  return (...args: unknown[]) => {
    Promise.resolve(handler(...args)).catch((err) => {
      logSocketError(socket, err, event);
      // The phone marks the message this was about as not sent.
      const clientTempId = (args[0] as { clientTempId?: unknown } | undefined)?.clientTempId;
      socket.emit('error_message', { error: 'Something went wrong. Please try again.', clientTempId });
    });
  };
}

export type { AuthedSocket };
