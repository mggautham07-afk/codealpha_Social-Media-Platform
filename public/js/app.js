// Starts the app: draws the frame around the pages and picks the page for each address.
import { api } from './api.js';
import { userList } from './components.js';
import { avatar, el, icon, toast } from './dom.js';
import {
  connectionsPage, errorPage, homePage, loginPage, peoplePage, postPage, profilePage, signupPage,
} from './pages.js';
import { navigate, session, setUser } from './session.js';

const root = document.getElementById('app');

const routes = [
  [/^\/$/, () => homePage('everyone')],
  [/^\/following$/, () => homePage('following')],
  [/^\/people$/, () => peoplePage()],
  [/^\/post\/(\d+)$/, (id) => postPage(id)],
  [/^\/u\/(\w+)$/, (username) => profilePage(username)],
  [/^\/u\/(\w+)\/(followers|following)$/, (username, kind) => connectionsPage(username, kind)],
];

/* Frame: menu on the left, page in the middle, suggestions on the right */

let main = null;

function drawFrame() {
  const { user } = session;
  const aside = el('aside', { class: 'aside', 'aria-label': 'People to follow', hidden: true });
  main = el('main', { class: 'main', tabindex: '-1' });

  root.replaceChildren(el('div', { class: 'frame' },
    el('header', { class: 'side' },
      el('a', { class: 'brand', href: '/' }, el('img', { src: '/favicon.svg', alt: '', width: 32, height: 32 }), 'Murmur'),
      el('nav', { class: 'menu', 'aria-label': 'Main' },
        el('a', { href: '/' }, icon('home'), 'Home'),
        el('a', { href: '/people' }, icon('people'), 'People'),
        el('a', { href: `/u/${user.username}` }, icon('user'), 'Profile')),
      el('div', { class: 'account' },
        avatar(user),
        el('div', { class: 'account__text' },
          el('strong', {}, user.name),
          el('span', { class: 'muted' }, `@${user.username}`)),
        el('button', { type: 'button', class: 'action', 'aria-label': 'Log out', title: 'Log out', onclick: logOut },
          icon('logout')))),
    main,
    aside));

  api.suggestions().then(({ users }) => {
    if (!users.length) return;
    aside.append(el('h2', {}, 'People to follow'), userList(users));
    aside.hidden = false;
  }, () => {}); // the page still works without suggestions
}

async function logOut() {
  try {
    await api.logout();
    history.replaceState(null, '', '/login');
    setUser(null);
  } catch (err) {
    toast(err.message);
  }
}

function markMenu(path) {
  for (const link of document.querySelectorAll('.menu a')) {
    const href = link.getAttribute('href');
    if (href === path || (href === '/' && path === '/following')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

/* Router */

async function loadPage(path) {
  try {
    for (const [pattern, page] of routes) {
      const match = path.match(pattern);
      if (match) return await page(...match.slice(1));
    }
    return errorPage({ status: 404 });
  } catch (err) {
    if (!err.status) console.error(err); // errors with a status came from the server and are expected
    return errorPage(err);
  }
}

let latest = 0;

async function render() {
  const request = ++latest;
  const path = location.pathname;

  if (!session.user) {
    // Logged out: show the form at the address they asked for, so logging in continues to it.
    main = null;
    const { title, node } = path === '/signup' ? signupPage() : loginPage();
    document.title = `${title} · Murmur`;
    root.replaceChildren(node);
    return;
  }
  if (path === '/login' || path === '/signup') {
    navigate('/', { replace: true });
    return;
  }

  if (!main) drawFrame();
  markMenu(path);
  main.setAttribute('aria-busy', 'true');
  const { title, node } = await loadPage(path);
  if (request !== latest) return; // they have already gone somewhere else

  document.title = `${title} · Murmur`;
  main.replaceChildren(node);
  main.removeAttribute('aria-busy');
}

document.addEventListener('navigate', async () => {
  await render();
  scrollTo(0, 0);
  main?.focus({ preventScroll: true });
});

addEventListener('popstate', render);

document.addEventListener('session-changed', () => {
  main = null; // the frame shows the user's name, so draw it again
  render();
});

document.addEventListener('session-expired', () => {
  if (!session.user) return;
  toast('You were logged out. Please log in again.');
  setUser(null);
});

// Links inside the app change the page without a reload. New-tab clicks behave as usual.
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="/"]');
  if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(link.getAttribute('href'));
});

try {
  session.user = (await api.me()).user;
} catch (err) {
  toast(err.message);
}
render();
