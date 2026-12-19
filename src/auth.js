import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError } from './http.js';

const scryptAsync = promisify(scrypt);
const COOKIE = 'murmur_session';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

/* Passwords: stored as "salt:hash", never in plain text. */

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':').map((part) => Buffer.from(part, 'hex'));
  return timingSafeEqual(hash, await scryptAsync(password, salt, 64));
}

/* Sessions: the browser holds a random token, the database holds only its hash. */

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

function readToken(req) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE) return value;
  }
  return null;
}

export function startSession(db, res, userId) {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(hashToken(token), userId, now + SESSION_MS);
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS });
}

export function endSession(db, req, res) {
  const token = readToken(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  res.clearCookie(COOKIE, cookieOptions);
}

/** Middleware: sets req.userId when the request carries a valid session, otherwise null. */
export function loadSession(db) {
  return (req, res, next) => {
    const token = readToken(req);
    const row = token && db
      .prepare('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?')
      .get(hashToken(token), Date.now());
    req.userId = row ? row.user_id : null;
    next();
  };
}

/** Middleware: rejects requests from people who are not logged in. */
export function requireLogin(req, res, next) {
  if (!req.userId) throw new HttpError(401, 'Please log in first.');
  next();
}
