// One function per page. Each returns { title, node }, once its data has loaded.
import { api } from './api.js';
import {
  composer, emptyState, field, followButton, followerCount, formSubmit, postCard, postFeed, userList,
} from './components.js';
import { avatar, el, icon, openDialog, plural } from './dom.js';
import { startFlock } from './flock.js';
import { navigate, session, setUser } from './session.js';

const pageHeader = (title, back) =>
  el('div', { class: 'page-header' },
    el('a', { class: 'action', href: back, 'aria-label': 'Back' }, icon('back')),
    el('h1', { class: 'page-title' }, title));

/* Log in and sign up */

function authPage({ title, fields, action, send, other }) {
  const sky = el('canvas', { class: 'auth__flock', 'aria-hidden': 'true' });
  startFlock(sky);
  return {
    title,
    node: el('main', { class: 'auth' },
      el('div', { class: 'auth__sky' },
        sky,
        el('div', { class: 'auth__intro' },
          el('p', { class: 'auth__brand' }, 'Murmur'),
          el('p', {}, 'Post short updates, follow people and join in the comments.'))),
      el('div', { class: 'auth__panel' },
        el('form', { class: 'form', novalidate: true, onsubmit: formSubmit(send) },
          el('h1', {}, title),
          fields,
          el('p', { class: 'form-error', role: 'alert' }),
          el('button', { class: 'button button--wide', type: 'submit' }, action),
          el('p', { class: 'muted form__other' }, other)))),
  };
}

const usernameInput = () =>
  el('input', { name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: 20 });

export const loginPage = () => authPage({
  title: 'Log in',
  action: 'Log in',
  fields: [
    field('Username', usernameInput()),
    field('Password', el('input', { name: 'password', type: 'password', autocomplete: 'current-password' })),
  ],
  send: async (values) => setUser((await api.login(values)).user),
  other: ['New here? ', el('a', { href: '/signup' }, 'Create an account')],
});

export const signupPage = () => authPage({
  title: 'Create an account',
  action: 'Create account',
  fields: [
    field('Name', el('input', { name: 'name', autocomplete: 'name', maxlength: 40 })),
    field('Username', usernameInput(), 'Letters, numbers and underscores.'),
    field('Password', el('input', { name: 'password', type: 'password', autocomplete: 'new-password' }), 'At least 8 characters.'),
  ],
  send: async (values) => setUser((await api.register(values)).user),
  other: ['Already have an account? ', el('a', { href: '/login' }, 'Log in')],
});

/* Home */

export async function homePage(feedName) {
  const empty = feedName === 'following'
    ? emptyState('Nothing here yet', 'Posts from people you follow show up here.',
      el('a', { class: 'button', href: '/people' }, 'Find people'))
    : emptyState('No posts yet', 'Write the first one in the box above.');
  const feed = await postFeed((cursor) => api.posts(feedName, cursor), empty);

  const tab = (name, href, label) =>
    el('a', { href, class: 'tab', 'aria-current': feedName === name && 'page' }, label);

  return {
    title: 'Home',
    node: el('div', {},
      el('h1', { class: 'visually-hidden' }, 'Home'),
      el('div', { class: 'panel' }, composer(feed.prepend)),
      el('nav', { class: 'tabs', 'aria-label': 'Feeds' },
        tab('everyone', '/', 'Everyone'),
        tab('following', '/following', 'Following')),
      feed.node),
  };
}

/* One post */

export async function postPage(id) {
  const { post } = await api.post(id);
  const card = postCard(post, {
    showComments: true,
    ondelete: () => navigate('/', { replace: true }),
  });
  return {
    title: `Post by ${post.author.name}`,
    node: el('div', {}, pageHeader('Post', '/'), el('div', { class: 'feed' }, card)),
  };
}

/* People */

export async function peoplePage() {
  const results = el('div', {});
  let latest = 0;

  const search = async (text) => {
    const request = ++latest;
    let content;
    try {
      const { users } = await api.searchUsers(text);
      content = users.length
        ? userList(users)
        : emptyState('No one found', `Nobody matches “${text}”. Check the spelling or try a shorter name.`);
    } catch (err) {
      content = emptyState("The search didn't work", err.message);
    }
    if (request === latest) results.replaceChildren(content); // ignore answers that arrive out of order
  };

  let timer;
  const input = el('input', {
    type: 'search',
    class: 'search',
    placeholder: 'Search by name or username',
    'aria-label': 'Search people',
    oninput: () => {
      clearTimeout(timer);
      timer = setTimeout(() => search(input.value.trim()), 200);
    },
  });

  await search('');
  return {
    title: 'People',
    node: el('div', {}, el('h1', { class: 'page-title' }, 'People'), input, results),
  };
}

/* Profiles */

// The same names as COLORS in src/users.js; each has an .avatar--<name> rule in style.css.
const COLORS = ['petrol', 'plum', 'rust', 'moss', 'indigo', 'rose', 'slate'];

function editProfile() {
  const { user } = session;
  const save = formSubmit(async (values) => {
    const { user: updated } = await api.updateProfile(values);
    dialog.close();
    setUser(updated);
  });

  const dialog = openDialog('Edit profile',
    el('form', { class: 'form dialog__body', novalidate: true, onsubmit: save },
      el('h2', {}, 'Edit profile'),
      field('Name', el('input', { name: 'name', value: user.name, maxlength: 40, autocomplete: 'name' })),
      field('Bio', el('textarea', { name: 'bio', rows: 3, maxlength: 160 }, user.bio), 'Up to 160 characters.'),
      el('fieldset', { class: 'swatches' },
        el('legend', {}, 'Avatar colour'),
        COLORS.map((color) => el('label', { class: `swatch avatar--${color}` },
          el('input', { type: 'radio', name: 'color', value: color, checked: color === user.color }),
          el('span', { class: 'visually-hidden' }, color)))),
      el('p', { class: 'form-error', role: 'alert' }),
      el('div', { class: 'dialog__actions' },
        el('button', { type: 'button', class: 'button button--quiet', onclick: () => dialog.close() }, 'Cancel'),
        el('button', { type: 'submit', class: 'button' }, 'Save'))));
}

export async function profilePage(username) {
  const { user } = await api.user(username);
  const empty = emptyState('No posts yet',
    user.isYou ? 'What you post will show up here.' : `When ${user.name} posts, you'll see it here.`);
  const feed = await postFeed((cursor) => api.userPosts(username, cursor), empty);
  const joined = new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return {
    title: `${user.name} (@${user.username})`,
    node: el('div', {},
      el('section', { class: 'profile panel', 'aria-label': 'Profile' },
        el('div', { class: 'profile__top' },
          avatar(user, 'large'),
          user.isYou
            ? el('button', { type: 'button', class: 'button button--quiet button--small', onclick: editProfile }, 'Edit profile')
            : followButton(user)),
        el('h1', {}, user.name),
        el('p', { class: 'muted' }, `@${user.username}`, user.followsYou && el('span', { class: 'tag' }, 'Follows you')),
        user.bio && el('p', { class: 'body' }, user.bio),
        el('p', { class: 'profile__facts muted' },
          followerCount(user),
          el('a', { href: `/u/${user.username}/following` },
            el('strong', {}, user.counts.following.toLocaleString()), ' following'),
          el('span', {}, plural(user.counts.posts, 'post')),
          el('span', {}, `Joined ${joined}`))),
      feed.node),
  };
}

/** The "followers" and "following" lists of a profile. */
export async function connectionsPage(username, kind) {
  const [{ user }, { users }] = await Promise.all([api.user(username), api.connections(username, kind)]);
  const text = kind === 'followers'
    ? { title: `People who follow ${user.name}`, empty: 'No followers yet', hint: `No one follows ${user.name} so far.` }
    : { title: `People ${user.name} follows`, empty: 'Not following anyone yet', hint: `${user.name} hasn't followed anyone so far.` };
  return {
    title: text.title,
    node: el('div', {},
      pageHeader(text.title, `/u/${user.username}`),
      users.length ? userList(users) : emptyState(text.empty, text.hint)),
  };
}

/* Errors */

export function errorPage(err) {
  if (err.status === 404) {
    return {
      title: 'Not found',
      node: emptyState("This page isn't here", 'It may have been deleted, or the link may be wrong.',
        el('a', { class: 'button', href: '/' }, 'Go to home')),
    };
  }
  const retry = () => navigate(location.pathname, { replace: true });
  return {
    title: 'Error',
    node: emptyState("This page didn't load", err.message,
      el('button', { type: 'button', class: 'button', onclick: retry }, 'Try again')),
  };
}
