# Murmur: a mini social media platform

Create a profile, post short updates, comment, like, and follow people.

![Home feed with a post and its comments](docs/home.png)

| Profile | Log in | Phone |
| --- | --- | --- |
| ![Profile page](docs/profile.png) | ![Log-in page](docs/login.png) | ![Home feed on a phone](docs/phone.png) |

## Features

- **User profiles:** sign up, log in, edit your name, bio and avatar colour, and search for people
- **Posts and comments:** write and delete posts and comments, in an Everyone feed or a Following feed
- **Likes and follows:** like posts, follow people, and see who follows whom
- Works on phones and computers, in light and dark mode

## Built with

| Part | Technology |
| --- | --- |
| Frontend | HTML, CSS and JavaScript, with no framework |
| Backend | Node.js and Express 5 |
| Database | SQLite, through Node's built-in `node:sqlite` module |

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer. There is no database to install.

```bash
npm install
npm run seed    # optional: adds demo accounts and posts
npm start
```

Open <http://localhost:4000>. After seeding, log in as `meera` with the password `password123`, or create your own account.

To use another port, set `PORT`. To start again with an empty app, stop the server and delete the `data` folder.

Run the tests with `npm test`.

## Project structure

```
server.js            Starts the server
src/
  app.js             Puts the Express app together
  db.js              Database tables
  auth.js            Password hashing and log-in sessions
  http.js            Error type and input checks
  users.js           User queries
  posts.js           Post queries
  seed.js            Demo data
  routes/            API endpoints: auth, users, posts
public/
  index.html         The single HTML page
  css/style.css      All styles
  js/
    app.js           Page frame and router
    pages.js         One function per page
    components.js    Post, comments, follow button, forms
    api.js           Calls to the server
    dom.js           Helpers that build elements
    session.js       The logged-in user
    flock.js         Birds on the log-in page
test/api.test.js     API tests
```

## Database

| Table | Holds | Links to |
| --- | --- | --- |
| `users` | username, name, bio, avatar colour, password hash | |
| `posts` | text, date | the user who wrote it |
| `comments` | text, date | a post and a user |
| `likes` | date | a post and a user, one row per pair |
| `followers` | date | the follower and the person followed, one row per pair |
| `sessions` | hashed log-in token, expiry date | a user |

Deleting a post also deletes its comments and likes.

## API

Everything except `/api/auth/...` needs a logged-in session.

| Method | Address | What it does |
| --- | --- | --- |
| POST | `/api/auth/register` | Create an account |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Log out |
| GET | `/api/auth/me` | The logged-in user, or `null` |
| PATCH | `/api/me` | Edit your profile |
| GET | `/api/suggestions` | People you don't follow yet |
| GET | `/api/users?q=` | Search people |
| GET | `/api/users/:username` | One profile |
| GET | `/api/users/:username/posts` | That person's posts |
| GET | `/api/users/:username/followers` | Who follows them |
| GET | `/api/users/:username/following` | Who they follow |
| PUT, DELETE | `/api/users/:username/follow` | Follow, unfollow |
| GET | `/api/posts?feed=everyone` | Feed (`everyone` or `following`) |
| POST | `/api/posts` | Write a post |
| GET, DELETE | `/api/posts/:id` | Read or delete a post |
| PUT, DELETE | `/api/posts/:id/like` | Like, unlike |
| GET, POST | `/api/posts/:id/comments` | Read or write comments |
| DELETE | `/api/comments/:id` | Delete a comment |

Post lists return 15 at a time. Send the `next` value back as `?before=` to get the following page.

## Security

- Passwords are salted and hashed with scrypt.
- The session cookie is `HttpOnly` and `SameSite=Lax`, and the database stores only a hash of its token.
- Every SQL query uses parameters, and user text is never inserted as HTML.
- The server checks who owns a post or comment before deleting it.

Before putting it online, serve it over HTTPS with `NODE_ENV=production` and add a limit on log-in attempts.

## Credits

Headings use [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), under the SIL Open Font License (`public/fonts/OFL-LICENSE.txt`).
