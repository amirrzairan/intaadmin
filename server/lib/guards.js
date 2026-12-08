import { ROLE_RANK } from './auth.js';

/**
 * Viewers are read-only: they may browse conversations but never send.
 * Used by the inbox/composer endpoints.
 */
export function requireWriter(req, res, next) {
  if (!req.role || ROLE_RANK[req.role] < ROLE_RANK.agent) {
    return res.status(403).json({ error: 'نقش «مشاهده‌گر» اجازه ارسال پیام ندارد.' });
  }
  next();
}
