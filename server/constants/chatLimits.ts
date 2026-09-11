/** Must stay in sync with mobile/src/constants/chat.ts (composer maxLength). */
export const MAX_CHAT_MESSAGE_CHARS = 1000;

/** Socket.IO engine.io payload cap (1 MiB). */
export const SOCKET_MAX_HTTP_BUFFER_SIZE = 1 * 1024 * 1024;

/** Burst of send_message events allowed per socket before refill. */
export const SEND_MESSAGE_BUCKET_CAPACITY = 8;

/** Milliseconds to restore one send_message token. */
export const SEND_MESSAGE_REFILL_MS = 400;

export const MESSAGE_TOO_LONG_ERROR = 'Message is too long';
export const MESSAGE_RATE_LIMIT_ERROR = 'You are sending messages too quickly';
