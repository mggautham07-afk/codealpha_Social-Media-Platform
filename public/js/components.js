// Pieces shared by several pages: forms, follow button, person row, post, comments and feed.
import { api } from './api.js';
import { avatar, confirmDialog, el, icon, plural, timeTag, toast, withButton } from './dom.js';
import { session } from './session.js';

/* Forms */

/** A labelled input with room for a hint and an error. `input` can be any form control. */
export function field(label, input, hint = '') {
  const id = `field-${input.name}`;
  input.id = id;
  input.setAttribute('aria-describedby', `${id}-note`);
  return el('div', { class: 'field' },
    el('label', { for: id }, label),
    input,
    el('p', { class: 'field__note', id: `${id}-note`, 'data-hint': hint }, hint));
}

function setFieldNote(input, error) {
  const note = document.getElementById(`${input.id}-note`);
  if (!note) return;
  note.textContent = error || note.dataset.hint;
  note.classList.toggle('is-error', Boolean(error));
  if (error) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

/** Sends a form with `send(values)`. Server errors appear under the input they belong to. */
export function formSubmit(send) {
  return async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('[type=submit]');
    const general = form.querySelector('.form-error');
    const inputs = [...form.elements].filter((input) => input.name);

    inputs.forEach((input) => setFieldNote(input, null));
    general.textContent = '';
    button.disabled = true;
    try {
      await send(Object.fromEntries(new FormData(form)));
    } catch (err) {
      const input = inputs.find((item) => item.name === err.field);
      if (input) {
        setFieldNote(input, err.message);
        input.focus();
      } else {
        general.textContent = err.message;
      }
    } finally {
      button.disabled = false;
    }
  };
}

/** A text box with a button and a character count, used for posts and comments. */
function textForm({ label, placeholder, action, max, rows, className, onsend }) {
  const input = el('textarea', { rows, placeholder, 'aria-label': label });
  const count = el('span', { class: 'text-form__count' });
  const button = el('button', { class: 'button', disabled: true }, action);

  const update = () => {
    const length = input.value.trim().length;
    const left = max - length;
    button.disabled = length === 0 || left < 0;
    count.textContent = left < 0 ? `${-left} too many` : left <= 50 ? `${left} left` : '';
    count.classList.toggle('is-error', left < 0);
  };

  const form = el('form', {
    class: `text-form ${className}`,
    onsubmit: async (event) => {
      event.preventDefault();
      await withButton(button, async () => {
        await onsend(input.value);
        input.value = ''; // only cleared once it is saved, so a failed send keeps the text
      });
      update();
      input.focus();
    },
  }, input, el('div', { class: 'text-form__end' }, count, button));

  input.addEventListener('input', update);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !button.disabled) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  return form;
}

export const composer = (onpost) =>
  el('section', { class: 'composer', 'aria-label': 'New post' },
    avatar(session.user),
    textForm({
      label: 'Write a post',
      placeholder: "What's going on?",
      action: 'Post',
      max: 500,
      rows: 2,
      className: 'text-form--post',
      onsend: async (body) => onpost((await api.createPost(body)).post),
    }));

/* People */

function showFollowing(button, on) {
  const { name } = button.dataset;
  button.textContent = on ? 'Following' : 'Follow';
  button.classList.toggle('button--quiet', on);
  button.setAttribute('aria-label', on ? `Following ${name}, select to unfollow` : `Follow ${name}`);
  button.dataset.on = on ? 'yes' : '';
}

export function followButton(user) {
  if (user.isYou) return null;
  const button = el('button', {
    type: 'button',
    class: 'button button--small',
    'data-follow': user.username,
    'data-name': user.name,
    onclick: () => withButton(button, async () => {
      const { user: updated } = await api.setFollow(user.username, !button.dataset.on);
      // The same person can be on screen twice (sidebar and profile), so update every copy.
      document.querySelectorAll(`[data-follow="${user.username}"]`)
        .forEach((copy) => showFollowing(copy, updated.isFollowing));
      document.querySelectorAll(`[data-followers-of="${user.username}"]`)
        .forEach((count) => count.replaceWith(followerCount(updated)));
    }),
  });
  showFollowing(button, user.isFollowing);
  return button;
}

/** "12 followers", linked to the list. Marked so that followButton can refresh it. */
export function followerCount({ username, counts }) {
  return el('a', { href: `/u/${username}/followers`, 'data-followers-of': username },
    el('strong', {}, counts.followers.toLocaleString()),
    counts.followers === 1 ? ' follower' : ' followers');
}

export const userRow = (user) =>
  el('li', { class: 'person' },
    avatar(user),
    el('div', { class: 'person__text' },
      el('a', { class: 'person__name', href: `/u/${user.username}` }, user.name),
      el('span', { class: 'muted' }, `@${user.username}`),
      user.bio && el('p', { class: 'person__bio' }, user.bio)),
    followButton(user));

export const userList = (users) => el('ul', { class: 'people' }, users.map(userRow));

/* Posts */

function likeButton(post) {
  const count = el('span', {});
  const button = el('button', { type: 'button', class: 'action action--like' }, icon('heart'), count);

  const show = (liked, likes) => {
    button.setAttribute('aria-pressed', String(liked));
    button.setAttribute('aria-label', `Like, ${plural(likes, 'like')}`);
    count.textContent = likes || '';
  };

  let busy = false;
  button.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    const liked = !post.liked;
    show(liked, post.likes + (liked ? 1 : -1)); // show it at once, then correct it from the server
    try {
      const { post: updated } = await api.setLike(post.id, liked);
      post.liked = updated.liked;
      post.likes = updated.likes;
    } catch (err) {
      toast(err.message);
    }
    show(post.liked, post.likes);
    busy = false;
  });

  show(post.liked, post.likes);
  return button;
}

/** A bin button that asks first, then runs `remove`. */
function deleteButton({ label, title, text, action, remove }) {
  const button = el('button', {
    type: 'button',
    class: 'action action--delete',
    'aria-label': label,
    onclick: async () => {
      if (await confirmDialog(title, text, action)) await withButton(button, remove);
    },
  }, icon('trash'));
  return button;
}

function commentItem(comment, ondelete) {
  const { author } = comment;
  const item = el('li', { class: 'comment' },
    avatar(author, 'small'),
    el('div', { class: 'comment__text' },
      el('div', { class: 'byline' },
        el('a', { class: 'byline__name', href: `/u/${author.username}` }, author.name),
        el('span', { class: 'muted' }, timeTag(comment.createdAt))),
      el('p', { class: 'body' }, comment.body)),
    comment.canDelete && deleteButton({
      label: `Delete comment by ${author.name}`,
      title: 'Delete this comment?',
      text: "You can't undo this.",
      action: 'Delete comment',
      remove: async () => {
        await api.deleteComment(comment.id);
        item.remove();
        ondelete();
      },
    }));
  return item;
}

/** The comments under a post. They load the first time the section is opened. */
function commentSection(post, oncount) {
  const list = el('ul', { class: 'comments__list' });
  const status = el('p', { class: 'muted' });
  const section = el('section', { class: 'comments', 'aria-label': 'Comments', hidden: true }, status);
  let loaded = false;

  const setCount = (n) => {
    post.comments = n;
    oncount();
  };
  const add = (comment) => list.append(commentItem(comment, () => setCount(post.comments - 1)));

  const form = textForm({
    label: 'Write a comment',
    placeholder: 'Write a comment',
    action: 'Comment',
    max: 300,
    rows: 1,
    className: 'text-form--comment',
    onsend: async (body) => {
      add((await api.createComment(post.id, body)).comment);
      setCount(post.comments + 1);
    },
  });

  const load = async () => {
    loaded = true;
    status.textContent = 'Loading comments…';
    try {
      const { comments } = await api.comments(post.id);
      comments.forEach(add);
      setCount(comments.length);
      section.replaceChildren(list, form);
    } catch (err) {
      loaded = false; // opening the section again retries
      status.textContent = err.message;
    }
  };

  return {
    section,
    toggle() {
      section.hidden = !section.hidden;
      if (!section.hidden && !loaded) load();
    },
  };
}

export function postCard(post, { ondelete, showComments = false }) {
  const { author } = post;
  const count = el('span', {});
  const commentButton = el('button', { type: 'button', class: 'action' }, icon('comment'), count);
  const comments = commentSection(post, () => updateCount());

  const updateCount = () => {
    count.textContent = post.comments || '';
    commentButton.setAttribute('aria-label', `Comments, ${post.comments}`);
    commentButton.setAttribute('aria-expanded', String(!comments.section.hidden));
  };
  const toggleComments = () => {
    comments.toggle();
    updateCount();
  };

  commentButton.addEventListener('click', toggleComments);
  updateCount();
  if (showComments) toggleComments();

  return el('article', { class: 'post', 'aria-label': `Post by ${author.name}` },
    avatar(author),
    el('div', { class: 'post__main' },
      el('header', { class: 'byline' },
        el('a', { class: 'byline__name', href: `/u/${author.username}` }, author.name),
        el('span', { class: 'byline__user muted' }, `@${author.username}`),
        el('a', { class: 'byline__time muted', href: `/post/${post.id}` }, timeTag(post.createdAt))),
      el('p', { class: 'body' }, post.body),
      el('footer', { class: 'post__actions' },
        likeButton(post),
        commentButton,
        post.canDelete && deleteButton({
          label: 'Delete post',
          title: 'Delete this post?',
          text: "Its likes and comments go with it. You can't undo this.",
          action: 'Delete post',
          remove: async () => {
            await api.deletePost(post.id);
            toast('Post deleted.');
            ondelete();
          },
        })),
      comments.section));
}

/**
 * A list of posts that loads page by page. `loadPage(cursor)` returns { posts, next };
 * `empty` is what to show when there are none.
 */
export async function postFeed(loadPage, empty) {
  const list = el('div', { class: 'feed' });
  const more = el('button', { type: 'button', class: 'button button--quiet feed__more' }, 'Show more posts');
  let cursor = null;

  const showEmpty = () => {
    if (!list.children.length && !cursor) list.append(empty);
  };
  const card = (post) => {
    const item = postCard(post, {
      ondelete: () => {
        item.remove();
        showEmpty();
      },
    });
    return item;
  };
  const load = async () => {
    const page = await loadPage(cursor);
    list.append(...page.posts.map(card));
    cursor = page.next;
    more.hidden = !cursor;
  };

  more.addEventListener('click', () => withButton(more, load));
  await load();
  showEmpty();

  return {
    node: el('div', {}, list, more),
    prepend(post) {
      empty.remove();
      list.prepend(card(post));
    },
  };
}

export const emptyState = (title, text, link) =>
  el('div', { class: 'empty' }, el('h2', {}, title), el('p', { class: 'muted' }, text), link);
