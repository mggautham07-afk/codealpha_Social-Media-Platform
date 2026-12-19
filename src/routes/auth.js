import { Router } from 'express';
import { endSession, hashPassword, startSession, verifyPassword } from '../auth.js';
import { HttpError, readText } from '../http.js';
import { COLORS, getUserById } from '../users.js';

const readPassword = (body) => {
  const password = body?.password;
  if (typeof password !== 'string' || password.length < 8) {
    throw new HttpError(400, 'Password needs at least 8 characters.', 'password');
  }
  if (password.length > 128) throw new HttpError(400, 'Password can be at most 128 characters.', 'password');
  return password;
};

export function authRoutes(db) {
  const router = Router();

  router.post('/register', async (req, res) => {
    const name = readText(req.body, 'name', { label: 'Name', max: 40 });
    const username = readText(req.body, 'username', { label: 'Username', min: 3, max: 20 }).toLowerCase();
    if (!/^[a-z0-9_]+$/.test(username)) {
      throw new HttpError(400, 'Use only letters, numbers and underscores.', 'username');
    }
    const passwordHash = await hashPassword(readPassword(req.body));
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];

    let userId;
    try {
      userId = db
        .prepare('INSERT INTO users (username, name, color, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(username, name, color, passwordHash, Date.now()).lastInsertRowid;
    } catch (err) {
      if (/UNIQUE constraint failed/.test(err.message)) {
        throw new HttpError(409, 'That username is taken. Try another one.', 'username');
      }
      throw err;
    }

    startSession(db, res, userId);
    res.status(201).json({ user: getUserById(db, userId) });
  });

  router.post('/login', async (req, res) => {
    const { username, password } = req.body ?? {};
    const row = typeof username === 'string' && typeof password === 'string'
      ? db.prepare('SELECT id, password_hash FROM users WHERE username = ?').get(username.trim().toLowerCase())
      : null;

    // One message for both cases, so the form doesn't reveal which usernames exist.
    if (!row || !(await verifyPassword(password, row.password_hash))) {
      throw new HttpError(401, 'Wrong username or password.');
    }

    startSession(db, res, row.id);
    res.json({ user: getUserById(db, row.id) });
  });

  router.post('/logout', (req, res) => {
    endSession(db, req, res);
    res.status(204).end();
  });

  // Answers with user: null when logged out, so the page can ask without causing an error.
  router.get('/me', (req, res) => {
    res.json({ user: req.userId ? getUserById(db, req.userId) : null });
  });

  return router;
}
