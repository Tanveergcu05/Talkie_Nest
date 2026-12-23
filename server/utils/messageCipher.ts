import { isSealed, open, seal } from './secretBox.js';

const contextOf = (chatId: string) => `message:${chatId}`;

/** Texts are stored so that the database alone does not show them. */
export const sealText = (text: string, chatId: string): string => seal(text, contextOf(chatId));

/** Also takes what is stored in the open: notes such as "VIEW ONCE", and "/media/..." addresses. */
export function openText(stored: string | null, chatId: string): string {
  if (!stored || !isSealed(stored)) return stored ?? '';
  return open(stored, contextOf(chatId)) ?? 'This message cannot be read.';
}
