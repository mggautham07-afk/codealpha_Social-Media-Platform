import express from 'express';
import { extname, join } from 'node:path';
import { loadSession, requireLogin } from './auth.js';
import { HttpError } from './http.js';
import { authRoutes } from './routes/auth.js';
import { postRoutes } from './routes/posts.js';
import { userRoutes } from './routes/users.js';

const PUBLIC_DIR = join(import.meta.dirname, '..', 'public');

/** Builds the Express app around a database, so the tests can pass in an empty one. */
export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    });
    next();
  });

  app.use(express.static(PUBLIC_DIR));

  app.use('/api', express.json({ limit: '20kb' }), loadSession(db));
  app.use('/api/auth', authRoutes(db));
  app.use('/api', requireLogin, userRoutes(db), postRoutes(db));
  app.use('/api', () => {
    throw new HttpError(404, 'No such endpoint.');
  });

  // Every other address is a page of the single-page app, which does its own routing.
  app.use((req, res, next) => {
    if (req.method !== 'GET' || extname(req.path)) return next();
    res.sendFile(join(PUBLIC_DIR, 'index.html'));
  });

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message, field: err.field });
    }
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ error: 'That request could not be read.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
  });

  return app;
}
