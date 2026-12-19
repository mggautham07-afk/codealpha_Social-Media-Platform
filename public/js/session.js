// The logged-in user, or null. app.js redraws the page whenever this changes.

export const session = { user: null };

export function setUser(user) {
  session.user = user;
  document.dispatchEvent(new Event('session-changed'));
}

/** Goes to another page of the app without reloading. */
export function navigate(path, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  document.dispatchEvent(new Event('navigate'));
}
