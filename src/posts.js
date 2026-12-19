const PAGE_SIZE = 15;

const POST_SELECT = `
  SELECT p.id, p.body, p.created_at, p.user_id, u.username, u.name, u.color,
    (SELECT COUNT(*) FROM likes    WHERE post_id = p.id) AS likes,
    (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS comments,
    EXISTS (SELECT 1 FROM likes WHERE post_id = p.id AND user_id = :viewer) AS liked,
    p.user_id = :viewer AS is_yours
  FROM posts p JOIN users u ON u.id = p.user_id`;

const toPost = (row) => ({
  id: row.id,
  body: row.body,
  createdAt: row.created_at,
  author: { username: row.username, name: row.name, color: row.color },
  likes: row.likes,
  comments: row.comments,
  liked: Boolean(row.liked),
  canDelete: Boolean(row.is_yours),
});

export function getPost(db, id, viewer) {
  const row = db.prepare(`${POST_SELECT} WHERE p.id = :id`).get({ id, viewer });
  return row && toPost(row);
}

/**
 * Returns one page of posts, newest first. `before` is the id of the last post already shown;
 * `next` in the result is the value to send for the following page, or null at the end.
 */
export function listPosts(db, { where = '1', params, before }) {
  const cursor = Number(before) > 0 ? Number(before) : Number.MAX_SAFE_INTEGER;
  const rows = db
    .prepare(`${POST_SELECT} WHERE ${where} AND p.id < :cursor ORDER BY p.id DESC LIMIT ${PAGE_SIZE + 1}`)
    .all({ ...params, cursor });
  const posts = rows.slice(0, PAGE_SIZE).map(toPost);
  return { posts, next: rows.length > PAGE_SIZE ? posts.at(-1).id : null };
}
