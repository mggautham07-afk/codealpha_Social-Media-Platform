import { Router } from 'express';
import { HttpError, readText } from '../http.js';
import { listPosts } from '../posts.js';
import { COLORS, findUserId, getUserById, listUsers } from '../users.js';

export function userRoutes(db) {
  const router = Router();

  // Edit your own profile
  router.patch('/me', (req, res) => {
    const name = readText(req.body, 'name', { label: 'Name', max: 40 });
    const bio = readText(req.body, 'bio', { label: 'Bio', min: 0, max: 160 });
    const { color } = req.body;
    if (!COLORS.includes(color)) throw new HttpError(400, 'Pick one of the listed colours.', 'color');

    db.prepare('UPDATE users SET name = ?, bio = ?, color = ? WHERE id = ?').run(name, bio, color, req.userId);
    res.json({ user: getUserById(db, req.userId) });
  });

  // People you don't follow yet, most followed first
  router.get('/suggestions', (req, res) => {
    const users = listUsers(db, `
      WHERE u.id <> :viewer AND is_following = 0
      ORDER BY followers DESC, u.id DESC LIMIT 4`, { viewer: req.userId });
    res.json({ users });
  });

  // Search by name or username; with no search text, everyone
  router.get('/users', (req, res) => {
    const text = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const pattern = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
    const users = listUsers(db, `
      WHERE u.username LIKE :pattern ESCAPE '\\' OR u.name LIKE :pattern ESCAPE '\\'
      ORDER BY followers DESC, u.username LIMIT 50`, { pattern, viewer: req.userId });
    res.json({ users });
  });

  router.get('/users/:username', (req, res) => {
    res.json({ user: getUserById(db, findUserId(db, req.params.username), req.userId) });
  });

  router.get('/users/:username/posts', (req, res) => {
    const params = { author: findUserId(db, req.params.username), viewer: req.userId };
    res.json(listPosts(db, { where: 'p.user_id = :author', params, before: req.query.before }));
  });

  router.get('/users/:username/followers', (req, res) => {
    const users = listUsers(db, `
      JOIN followers f ON f.follower_id = u.id
      WHERE f.followee_id = :id ORDER BY f.created_at DESC`,
    { id: findUserId(db, req.params.username), viewer: req.userId });
    res.json({ users });
  });

  router.get('/users/:username/following', (req, res) => {
    const users = listUsers(db, `
      JOIN followers f ON f.followee_id = u.id
      WHERE f.follower_id = :id ORDER BY f.created_at DESC`,
    { id: findUserId(db, req.params.username), viewer: req.userId });
    res.json({ users });
  });

  // Follow and unfollow. Repeating either one changes nothing.
  router.put('/users/:username/follow', (req, res) => {
    const id = findUserId(db, req.params.username);
    if (id === req.userId) throw new HttpError(400, "You can't follow yourself.");
    db.prepare('INSERT INTO followers (follower_id, followee_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
      .run(req.userId, id, Date.now());
    res.json({ user: getUserById(db, id, req.userId) });
  });

  router.delete('/users/:username/follow', (req, res) => {
    const id = findUserId(db, req.params.username);
    db.prepare('DELETE FROM followers WHERE follower_id = ? AND followee_id = ?').run(req.userId, id);
    res.json({ user: getUserById(db, id, req.userId) });
  });

  return router;
}
