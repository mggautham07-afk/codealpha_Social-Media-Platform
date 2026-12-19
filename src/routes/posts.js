import { Router } from 'express';
import { HttpError, readId, readText } from '../http.js';
import { getPost, listPosts } from '../posts.js';

export function postRoutes(db) {
  const router = Router();

  const requirePost = (req) => {
    const post = getPost(db, readId(req.params.id, 'Post'), req.userId);
    if (!post) throw new HttpError(404, 'Post not found.');
    return post;
  };

  /* Posts */

  // ?feed=following shows you and the people you follow; anything else shows everyone.
  router.get('/posts', (req, res) => {
    const where = req.query.feed === 'following'
      ? '(p.user_id = :viewer OR p.user_id IN (SELECT followee_id FROM followers WHERE follower_id = :viewer))'
      : '1';
    res.json(listPosts(db, { where, params: { viewer: req.userId }, before: req.query.before }));
  });

  router.post('/posts', (req, res) => {
    const body = readText(req.body, 'body', { label: 'Post', max: 500 });
    const { lastInsertRowid } = db
      .prepare('INSERT INTO posts (user_id, body, created_at) VALUES (?, ?, ?)')
      .run(req.userId, body, Date.now());
    res.status(201).json({ post: getPost(db, lastInsertRowid, req.userId) });
  });

  router.get('/posts/:id', (req, res) => {
    res.json({ post: requirePost(req) });
  });

  router.delete('/posts/:id', (req, res) => {
    const post = requirePost(req);
    if (!post.canDelete) throw new HttpError(403, 'You can only delete your own posts.');
    db.prepare('DELETE FROM posts WHERE id = ?').run(post.id);
    res.status(204).end();
  });

  /* Likes. Repeating a like or an unlike changes nothing. */

  router.put('/posts/:id/like', (req, res) => {
    const { id } = requirePost(req);
    db.prepare('INSERT INTO likes (post_id, user_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
      .run(id, req.userId, Date.now());
    res.json({ post: getPost(db, id, req.userId) });
  });

  router.delete('/posts/:id/like', (req, res) => {
    const { id } = requirePost(req);
    db.prepare('DELETE FROM likes WHERE post_id = ? AND user_id = ?').run(id, req.userId);
    res.json({ post: getPost(db, id, req.userId) });
  });

  /* Comments. A comment can be deleted by its writer or by the owner of the post. */

  const COMMENT_SELECT = `
    SELECT c.id, c.body, c.created_at, u.username, u.name, u.color,
      (c.user_id = :viewer OR p.user_id = :viewer) AS can_delete
    FROM comments c
    JOIN users u ON u.id = c.user_id
    JOIN posts p ON p.id = c.post_id`;

  const toComment = (row) => ({
    id: row.id,
    body: row.body,
    createdAt: row.created_at,
    author: { username: row.username, name: row.name, color: row.color },
    canDelete: Boolean(row.can_delete),
  });

  const getComment = (id, viewer) => {
    const row = db.prepare(`${COMMENT_SELECT} WHERE c.id = :id`).get({ id, viewer });
    if (!row) throw new HttpError(404, 'Comment not found.');
    return toComment(row);
  };

  router.get('/posts/:id/comments', (req, res) => {
    const { id } = requirePost(req);
    const rows = db.prepare(`${COMMENT_SELECT} WHERE c.post_id = :id ORDER BY c.id`).all({ id, viewer: req.userId });
    res.json({ comments: rows.map(toComment) });
  });

  router.post('/posts/:id/comments', (req, res) => {
    const { id } = requirePost(req);
    const body = readText(req.body, 'body', { label: 'Comment', max: 300 });
    const { lastInsertRowid } = db
      .prepare('INSERT INTO comments (post_id, user_id, body, created_at) VALUES (?, ?, ?, ?)')
      .run(id, req.userId, body, Date.now());
    res.status(201).json({ comment: getComment(lastInsertRowid, req.userId) });
  });

  router.delete('/comments/:id', (req, res) => {
    const comment = getComment(readId(req.params.id, 'Comment'), req.userId);
    if (!comment.canDelete) throw new HttpError(403, "You can't delete this comment.");
    db.prepare('DELETE FROM comments WHERE id = ?').run(comment.id);
    res.status(204).end();
  });

  return router;
}
