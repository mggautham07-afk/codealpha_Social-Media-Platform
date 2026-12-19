// Talks to the server. Every function returns parsed JSON or throws an Error with a readable message.

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach the server. Check that it is running, then try again.");
  }

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;

  if (res.status === 401 && path !== '/auth/login') document.dispatchEvent(new Event('session-expired'));
  throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), {
    status: res.status,
    field: data.field,
  });
}

const user = (username) => `/users/${encodeURIComponent(username)}`;
const before = (cursor) => (cursor ? `before=${cursor}` : '');

export const api = {
  me: () => request('GET', '/auth/me'),
  register: (form) => request('POST', '/auth/register', form),
  login: (form) => request('POST', '/auth/login', form),
  logout: () => request('POST', '/auth/logout'),

  updateProfile: (form) => request('PATCH', '/me', form),
  suggestions: () => request('GET', '/suggestions'),
  searchUsers: (text) => request('GET', `/users?q=${encodeURIComponent(text)}`),
  user: (username) => request('GET', user(username)),
  userPosts: (username, cursor) => request('GET', `${user(username)}/posts?${before(cursor)}`),
  connections: (username, kind) => request('GET', `${user(username)}/${kind}`),
  setFollow: (username, on) => request(on ? 'PUT' : 'DELETE', `${user(username)}/follow`),

  posts: (feed, cursor) => request('GET', `/posts?feed=${feed}&${before(cursor)}`),
  post: (id) => request('GET', `/posts/${id}`),
  createPost: (body) => request('POST', '/posts', { body }),
  deletePost: (id) => request('DELETE', `/posts/${id}`),
  setLike: (id, on) => request(on ? 'PUT' : 'DELETE', `/posts/${id}/like`),

  comments: (postId) => request('GET', `/posts/${postId}/comments`),
  createComment: (postId, body) => request('POST', `/posts/${postId}/comments`, { body }),
  deleteComment: (id) => request('DELETE', `/comments/${id}`),
};
