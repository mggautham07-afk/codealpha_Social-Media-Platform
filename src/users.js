import { HttpError } from './http.js';

/** Avatar colours. Each name has a matching .avatar--<name> rule in style.css. */
export const COLORS = ['petrol', 'plum', 'rust', 'moss', 'indigo', 'rose', 'slate'];

// :viewer is the logged-in user, so every profile also says how it relates to them.
const USER_SELECT = `
  SELECT u.id, u.username, u.name, u.bio, u.color, u.created_at,
    (SELECT COUNT(*) FROM posts     WHERE user_id = u.id)     AS posts,
    (SELECT COUNT(*) FROM followers WHERE followee_id = u.id) AS followers,
    (SELECT COUNT(*) FROM followers WHERE follower_id = u.id) AS following,
    EXISTS (SELECT 1 FROM followers WHERE follower_id = :viewer AND followee_id = u.id) AS is_following,
    EXISTS (SELECT 1 FROM followers WHERE follower_id = u.id AND followee_id = :viewer) AS follows_you,
    u.id = :viewer AS is_you
  FROM users u`;

const toUser = (row) => ({
  username: row.username,
  name: row.name,
  bio: row.bio,
  color: row.color,
  createdAt: row.created_at,
  counts: { posts: row.posts, followers: row.followers, following: row.following },
  isFollowing: Boolean(row.is_following),
  followsYou: Boolean(row.follows_you),
  isYou: Boolean(row.is_you),
});

export const listUsers = (db, tail, params) => db.prepare(`${USER_SELECT} ${tail}`).all(params).map(toUser);

export const getUserById = (db, id, viewer = id) => listUsers(db, 'WHERE u.id = :id', { id, viewer })[0];

/** Looks up a user's id from the name in the URL, or throws 404. */
export function findUserId(db, username) {
  const row = db.prepare('SELECT id FROM users WHERE username = ?').get(String(username).toLowerCase());
  if (!row) throw new HttpError(404, 'User not found.');
  return row.id;
}
