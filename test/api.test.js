import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db.js';

const db = openDatabase(':memory:');
let server;
let base;

before(async () => {
  await new Promise((resolve) => {
    server = createApp(db).listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

/** A small API client that remembers its own session cookie, like a separate browser. */
function client() {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(`${base}/api${path}`, {
      method,
      headers: { cookie, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : null };
  };
}

async function signUp(username, name = username) {
  const api = client();
  const { status } = await api('POST', '/auth/register', { username, name, password: 'correct-horse' });
  assert.equal(status, 201);
  return api;
}

test('sign up, log out and log in', async () => {
  const api = await signUp('Asha', 'Asha K');
  assert.equal((await api('GET', '/auth/me')).data.user.username, 'asha');

  assert.equal((await api('POST', '/auth/logout')).status, 204);
  assert.equal((await api('GET', '/auth/me')).data.user, null);
  assert.equal((await api('GET', '/posts')).status, 401);

  assert.equal((await api('POST', '/auth/login', { username: 'asha', password: 'wrong-password' })).status, 401);
  assert.equal((await api('POST', '/auth/login', { username: 'nobody', password: 'correct-horse' })).status, 401);
  assert.equal((await api('POST', '/auth/login', { username: 'ASHA', password: 'correct-horse' })).status, 200);
});

test('logging out ends the session on the server, not only in the browser', async () => {
  const res = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'replay', name: 'Replay', password: 'correct-horse' }),
  });
  const setCookie = res.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);

  const headers = { cookie: setCookie.split(';')[0] };
  assert.equal((await fetch(`${base}/api/posts`, { headers })).status, 200);
  await fetch(`${base}/api/auth/logout`, { method: 'POST', headers });
  assert.equal((await fetch(`${base}/api/posts`, { headers })).status, 401);
});

test('sign-up rejects bad input and names the field', async () => {
  const api = client();
  const good = { username: 'valid_name', name: 'Valid', password: 'correct-horse' };
  for (const [change, field] of [
    [{ username: 'ab' }, 'username'],
    [{ username: 'has space' }, 'username'],
    [{ username: 'asha' }, 'username'],
    [{ name: '   ' }, 'name'],
    [{ name: { a: 1 } }, 'name'],
    [{ password: 'short' }, 'password'],
  ]) {
    const { status, data } = await api('POST', '/auth/register', { ...good, ...change });
    assert.ok(status === 400 || status === 409, `${JSON.stringify(change)} gave ${status}`);
    assert.equal(data.field, field);
  }
  assert.equal((await api('POST', '/auth/register')).status, 400);
});

test('passwords are stored hashed', () => {
  const { password_hash: hash } = db.prepare("SELECT password_hash FROM users WHERE username = 'asha'").get();
  assert.match(hash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
});

test('posts: create, read, and delete only your own', async () => {
  const bina = await signUp('bina');
  const chris = await signUp('chris');

  assert.equal((await bina('POST', '/posts', { body: '   ' })).status, 400);
  assert.equal((await bina('POST', '/posts', { body: 'x'.repeat(501) })).status, 400);

  const { status, data } = await bina('POST', '/posts', { body: '  <b>hello</b>  ' });
  assert.equal(status, 201);
  assert.equal(data.post.body, '<b>hello</b>');
  assert.equal(data.post.canDelete, true);

  const seen = await chris('GET', `/posts/${data.post.id}`);
  assert.equal(seen.data.post.canDelete, false);
  assert.equal((await chris('DELETE', `/posts/${data.post.id}`)).status, 403);
  assert.equal((await bina('DELETE', `/posts/${data.post.id}`)).status, 204);
  assert.equal((await bina('GET', `/posts/${data.post.id}`)).status, 404);
  assert.equal((await bina('GET', '/posts/abc')).status, 404);
});

test('likes count once per person', async () => {
  const dev = await signUp('dev');
  const ela = await signUp('ela');
  const { id } = (await dev('POST', '/posts', { body: 'Like me' })).data.post;

  await ela('PUT', `/posts/${id}/like`);
  const twice = await ela('PUT', `/posts/${id}/like`);
  assert.deepEqual([twice.data.post.likes, twice.data.post.liked], [1, true]);
  assert.equal((await dev('GET', `/posts/${id}`)).data.post.liked, false);

  const undone = await ela('DELETE', `/posts/${id}/like`);
  assert.deepEqual([undone.data.post.likes, undone.data.post.liked], [0, false]);
  assert.equal((await ela('PUT', '/posts/999999/like')).status, 404);
});

test('comments: the writer or the post owner can delete', async () => {
  const owner = await signUp('owner');
  const guest = await signUp('guest');
  const other = await signUp('other');
  const { id } = (await owner('POST', '/posts', { body: 'Talk to me' })).data.post;

  const first = (await guest('POST', `/posts/${id}/comments`, { body: 'First' })).data.comment;
  const second = (await guest('POST', `/posts/${id}/comments`, { body: 'Second' })).data.comment;
  assert.equal((await guest('POST', `/posts/${id}/comments`, { body: '' })).status, 400);
  assert.equal((await owner('GET', `/posts/${id}`)).data.post.comments, 2);

  const { comments } = (await other('GET', `/posts/${id}/comments`)).data;
  assert.deepEqual(comments.map((c) => [c.body, c.canDelete]), [['First', false], ['Second', false]]);

  assert.equal((await other('DELETE', `/comments/${first.id}`)).status, 403);
  assert.equal((await guest('DELETE', `/comments/${first.id}`)).status, 204);
  assert.equal((await owner('DELETE', `/comments/${second.id}`)).status, 204);

  await guest('POST', `/posts/${id}/comments`, { body: 'Goes with the post' });
  await owner('DELETE', `/posts/${id}`);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE post_id = ?').get(id).n, 0);
});

test('following changes the counts, the lists and the feed', async () => {
  const fan = await signUp('fan');
  const star = await signUp('star');
  await star('POST', '/posts', { body: 'From the star' });

  const feed = async () => (await fan('GET', '/posts?feed=following')).data.posts.map((p) => p.body);
  assert.deepEqual(await feed(), []);

  await fan('PUT', '/users/star/follow');
  const { user } = (await fan('PUT', '/users/star/follow')).data;
  assert.deepEqual([user.counts.followers, user.isFollowing], [1, true]);
  assert.deepEqual(await feed(), ['From the star']);

  assert.deepEqual((await star('GET', '/users/star/followers')).data.users.map((u) => u.username), ['fan']);
  assert.deepEqual((await star('GET', '/users/fan/following')).data.users.map((u) => u.username), ['star']);
  assert.equal((await star('GET', '/users/fan')).data.user.followsYou, true);

  const names = (await fan('GET', '/suggestions')).data.users.map((u) => u.username);
  assert.ok(!names.includes('star') && !names.includes('fan'));

  assert.equal((await fan('DELETE', '/users/star/follow')).data.user.counts.followers, 0);
  assert.deepEqual(await feed(), []);
  assert.equal((await fan('PUT', '/users/fan/follow')).status, 400);
  assert.equal((await fan('PUT', '/users/no_such_user/follow')).status, 404);
});

test('profiles can be edited and searched', async () => {
  const api = await signUp('gita_1', 'Gita');
  const edited = await api('PATCH', '/me', { name: 'Gita Sen', bio: 'Hello', color: 'moss' });
  assert.deepEqual([edited.data.user.name, edited.data.user.bio, edited.data.user.color], ['Gita Sen', 'Hello', 'moss']);
  assert.equal((await api('PATCH', '/me', { name: 'Gita', bio: '', color: 'nope' })).status, 400);
  assert.equal((await api('PATCH', '/me', { name: 'Gita', bio: 'x'.repeat(161), color: 'moss' })).status, 400);

  const search = async (q) => (await api('GET', `/users?q=${encodeURIComponent(q)}`)).data.users.map((u) => u.username);
  assert.deepEqual(await search('gita sen'), ['gita_1']);
  assert.deepEqual(await search('_'), ['gita_1']);
  assert.deepEqual(await search('%'), []);
});

test('the feed pages through every post without repeats', async () => {
  const api = await signUp('writer');
  for (let i = 1; i <= 33; i += 1) await api('POST', '/posts', { body: `Post ${i}` });

  const seen = [];
  let cursor = '';
  do {
    const { data } = await api('GET', `/users/writer/posts?before=${cursor}`);
    seen.push(...data.posts.map((p) => p.body));
    cursor = data.next;
  } while (cursor);
  assert.deepEqual(seen, Array.from({ length: 33 }, (_, i) => `Post ${33 - i}`));
});

test('unknown addresses: JSON for the API, the app for pages, 404 for files', async () => {
  const api = await signUp('lost');
  assert.equal((await api('GET', '/nothing')).status, 404);
  const page = await fetch(`${base}/u/lost`);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.equal((await fetch(`${base}/missing.js`)).status, 404);

  const broken = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops',
  });
  assert.equal(broken.status, 400);
});
