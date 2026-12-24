import { createHmac } from 'crypto';
import { env } from '../config/env.js';

/** One-way code of a phone number, to remember that it was paid without keeping the number. */
export const phoneHash = (purpose: 'referral' | 'welcome', phone: string) =>
  createHmac('sha256', env.documentEncryptionKey || env.jwtSecret).update(`${purpose}-phone:${phone}`).digest('hex');
