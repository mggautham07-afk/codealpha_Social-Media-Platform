// Fills an empty database with demo accounts and posts: npm run seed
import { hashPassword } from './auth.js';
import { DB_FILE, openDatabase } from './db.js';

const PASSWORD = 'password123';
const MINUTE = 60 * 1000;

const users = [
  { username: 'meera', name: 'Meera Nair', color: 'petrol', bio: 'Front-end developer. Filter coffee first, code second.' },
  { username: 'arjun', name: 'Arjun Rao', color: 'rust', bio: 'Night trains, street photography and too many tabs open.' },
  { username: 'sofia', name: 'Sofia Marques', color: 'plum', bio: 'Illustrator. I draw birds I have not seen yet.' },
  { username: 'kabir', name: 'Kabir Anand', color: 'moss', bio: 'Growing tomatoes on a fourth-floor balcony.' },
  { username: 'lena', name: 'Lena Vogt', color: 'indigo', bio: 'Physics student. Runs slowly, reads quickly.' },
  { username: 'tobi', name: 'Tobi Adeyemi', color: 'rose', bio: '' },
];

// Oldest first. `ago` is in minutes.
const posts = [
  { by: 'kabir', ago: 4100, body: 'Day 41 of the balcony tomatoes: one flower. One. I have told everyone I know.' },
  { by: 'lena', ago: 2950, body: 'Finished my first 10k this morning. I came in behind a man pushing a pram, and I regret nothing.' },
  { by: 'arjun', ago: 2700, body: 'The 23:40 to Madurai has the best chai of any train I have been on. I will not be taking questions.' },
  { by: 'sofia', ago: 1500, body: 'Drew forty starlings today and they all look slightly annoyed. Keeping it.' },
  { by: 'tobi', ago: 1320, body: 'What is one book you have read more than twice?' },
  { by: 'meera', ago: 410, body: 'Spent two hours chasing a layout bug.\n\nIt was a missing closing tag. It is always a missing closing tag.' },
  { by: 'kabir', ago: 95, body: 'Update: the flower is now a tomato. It is the size of a pea and I would do anything for it.' },
  { by: 'lena', ago: 22, body: 'Library is open until midnight this week. If you are revising too, I am at the long table by the window.' },
];

// [writer, index of the post above, minutes ago, text]
const comments = [
  ['meera', 0, 4050, 'Please post a photo of the flower.'],
  ['tobi', 1, 2900, 'A 10k is a 10k. Well done!'],
  ['arjun', 1, 2880, 'That pram has been training for months.'],
  ['sofia', 2, 2600, 'Adding this to my list of reasons to visit.'],
  ['lena', 4, 1290, 'The Left Hand of Darkness. Four times so far.'],
  ['meera', 4, 1200, 'Malgudi Days, every summer.'],
  ['arjun', 5, 380, 'The closing tag was inside us all along.'],
  ['sofia', 6, 80, 'Name it.'],
  ['kabir', 6, 74, 'Its name is Gerald.'],
];

const likes = {
  0: ['meera', 'sofia'], 1: ['meera', 'arjun', 'tobi', 'kabir'], 2: ['sofia', 'lena'], 3: ['meera', 'kabir', 'tobi'],
  4: ['lena'], 5: ['arjun', 'lena', 'sofia', 'tobi'], 6: ['meera', 'sofia', 'lena', 'arjun', 'tobi'], 7: ['meera'],
};

const follows = {
  meera: ['arjun', 'sofia', 'kabir'], arjun: ['meera', 'lena'], sofia: ['meera', 'kabir', 'arjun'],
  kabir: ['sofia'], lena: ['meera', 'arjun', 'tobi'], tobi: ['lena', 'kabir', 'meera'],
};

const db = openDatabase(DB_FILE);

if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0) {
  console.log('The database already has accounts in it, so nothing was changed.');
  console.log('To start again with only the demo data, delete the data folder and run this again.');
  process.exit(0);
}

const now = Date.now();
const passwordHash = await hashPassword(PASSWORD);
const userIds = {};
const postIds = [];

db.exec('BEGIN');

const addUser = db.prepare('INSERT INTO users (username, name, bio, color, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)');
for (const [i, u] of users.entries()) {
  const joined = now - (60 - i * 7) * 24 * 60 * MINUTE;
  userIds[u.username] = addUser.run(u.username, u.name, u.bio, u.color, passwordHash, joined).lastInsertRowid;
}

const addPost = db.prepare('INSERT INTO posts (user_id, body, created_at) VALUES (?, ?, ?)');
for (const p of posts) postIds.push(addPost.run(userIds[p.by], p.body, now - p.ago * MINUTE).lastInsertRowid);

const addComment = db.prepare('INSERT INTO comments (post_id, user_id, body, created_at) VALUES (?, ?, ?, ?)');
for (const [by, post, ago, body] of comments) addComment.run(postIds[post], userIds[by], body, now - ago * MINUTE);

const addLike = db.prepare('INSERT INTO likes (post_id, user_id, created_at) VALUES (?, ?, ?)');
for (const [post, names] of Object.entries(likes)) {
  for (const name of names) addLike.run(postIds[post], userIds[name], now);
}

const addFollow = db.prepare('INSERT INTO followers (follower_id, followee_id, created_at) VALUES (?, ?, ?)');
for (const [follower, names] of Object.entries(follows)) {
  for (const name of names) addFollow.run(userIds[follower], userIds[name], now);
}

db.exec('COMMIT');

console.log(`Added ${users.length} demo accounts and ${posts.length} posts.`);
console.log(`Log in as "meera" (or ${users.slice(1).map((u) => u.username).join(', ')}) with the password "${PASSWORD}".`);
