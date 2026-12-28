# Full-Stack CRUD Interview Questions and Answers

These questions use the User Registry project as context: HTML/CSS and browser JavaScript, Node.js/Express, `cors`, `mysql2`, and MySQL.

## Application architecture

### 1. What does CRUD mean, and how is it implemented here?

CRUD means Create, Read, Update, and Delete. This app maps those actions to HTTP and SQL:

| Action | HTTP | API route | SQL |
| --- | --- | --- | --- |
| Create | `POST` | `/api/users` | `INSERT` |
| Read | `GET` | `/api/users` | `SELECT` |
| Update | `PUT` | `/api/users/:id` | `UPDATE` |
| Delete | `DELETE` | `/api/users/:id` | `DELETE` |

Express validates each request and communicates with MySQL. The browser renders JSON responses in the page.

### 2. What is the request flow when a user submits the registration form?

The browser's form submit handler prevents the normal browser navigation, reads and trims field values, creates a JavaScript object, serializes it as JSON, and sends it with `fetch()` to `POST /api/users`. Express parses JSON into `request.body`; the route validates values, hashes the password, and executes a parameterized insert. It returns JSON and an HTTP status. The browser displays the result and requests the user list again.

### 3. Why is the frontend and API served by the same Node server?

The app's `index.html`, `script.js`, and `/api/...` endpoints use the same host, port, and protocol. The frontend can call relative URLs such as `/api/users`, so there is no separate frontend URL to configure and normal CRUD interactions do not cause page redirects. CORS is also registered for situations where a separate frontend origin is used.

### 4. What do Express and Node.js each do?

Node.js runs JavaScript on the server and provides runtime capabilities such as HTTP networking and the `crypto` module. Express is a Node.js framework that organizes middleware and routes, serves the HTML/JavaScript files, parses requests through middleware, and sends HTTP responses.

## Validation and HTTP

### 5. Why validate on both the frontend and backend?

HTML validation (for example `required`, `type="email"`, and `maxlength`) gives immediate feedback and improves usability. It is not a security boundary: anyone can bypass the browser and call the API directly. Backend validation is therefore mandatory before database access. MySQL constraints such as `NOT NULL` and `UNIQUE` provide a further integrity layer.

### 6. What does `express.json()` do?

`express.json({ limit: "10kb" })` parses JSON request bodies and makes the parsed value available as `request.body`. It also limits the accepted body size. The application's error middleware returns a JSON error for malformed or oversized request bodies.

### 7. Which HTTP status codes does this API use?

- `200 OK`: successful list, update, and delete responses.
- `201 Created`: successful account registration.
- `400 Bad Request`: invalid fields, malformed JSON, or invalid user ID.
- `404 Not Found`: requested user does not exist or API route is unknown.
- `409 Conflict`: email violates the unique database constraint.
- `500 Internal Server Error`: unexpected database or server failure.

The browser checks `response.ok` and reads the JSON `message` so failed requests do not look like successes.

### 8. Why use `event.preventDefault()` in the form handler?

The default HTML form submission navigates or reloads the document. Calling `event.preventDefault()` lets JavaScript send a `fetch()` request and update messages and the table in place.

### 9. What is CORS and why is `cors` used?

Browsers restrict scripts that make requests across different origins (different scheme, host, or port). CORS is a browser-enforced mechanism where a server opts in by sending response headers. This project registers Express's `cors()` middleware. Its current default allows all origins; production deployments should specify the trusted frontend origins.

## Data and database

### 10. Why use parameterized SQL queries?

Queries use placeholders such as `WHERE id = ?` and pass values separately to `db.execute`. This separates SQL syntax from user input and mitigates SQL injection. Validation and database constraints are still needed for valid data and integrity.

### 11. How does the database prevent duplicate email addresses?

The `emailId` column has a `UNIQUE` constraint. The backend normalizes emails to lowercase and attempts the insert/update. MySQL's constraint is authoritative, including when two requests arrive at nearly the same time. The server maps MySQL's duplicate-key error to `409 Conflict`.

### 12. What is a connection pool?

A connection pool keeps a bounded set of database connections available for requests. The server uses `mysql.createPool()` with `connectionLimit: 10` and `database.promise()`. The promise interface lets Express route handlers use `await` and `try/catch` with queries.

### 13. Why does the API not return the password or its hash?

Neither is needed to display or edit the user record. Returning them would expose sensitive authentication data to the browser. The SQL `SELECT` uses an explicit allowlist of public columns: ID, first name, last name, and email.

### 14. How are passwords stored safely?

The server generates a fresh random salt for each password and derives a hash using Node's `crypto.scrypt`. It stores the salt and derived hash, not the original password. A salted one-way hash cannot be decoded into the password. A real login feature would need to re-hash a submitted password with the stored salt and compare values safely; this project does not implement login.

### 15. What happens when updating without a new password?

The edit form makes the password optional and sends no `password` property when its field is blank. The server recognizes an omitted password on an update and runs SQL that updates only the name and email fields. If a password is included, it is validated, hashed, and included in the update query.

### 16. Why can an update return zero affected rows even if the user exists?

MySQL may report zero changed rows when the new field values are identical to the existing values. The server makes a follow-up `SELECT id` only when `affectedRows` is zero. It returns `404` only if that ID is absent; unchanged values are treated as a successful update.

## JavaScript and error handling

### 17. How are conditions used in the CRUD frontend?

The form handler checks whether `editingUserId` is `null`: null means create (`POST`), otherwise update (`PUT`). The password is included only when non-empty. The table renderer checks whether there are zero users and shows an empty-state row; otherwise it renders a row for each user. Delete checks the confirmation result before calling the API.

### 18. How are loops used?

`users.forEach(...)` in `script.js` walks the API response array and constructs a table row with safe DOM APIs for each user. During old-schema migration, the backend loops over legacy rows, hashes passwords that need migration, and updates each corresponding database record.

### 19. What do `async` and `await` provide?

`fetch()` and database queries take time and complete asynchronously. Marking a function `async` lets it return a promise; `await` lets the function continue after that promise settles without blocking Node's event loop. This keeps handlers readable while serving other requests.

### 20. How does the app handle errors?

The frontend wraps network requests and JSON parsing in `try/catch`, checks HTTP status, and shows the returned error message in an accessible status area. The backend catches database errors, logs details on the server, maps known cases to suitable HTTP codes, and returns a safe JSON response. A dedicated Express error handler responds to malformed or oversized JSON.

## Runtime and project setup

### 21. What is the role of `package.json`?

`package.json` describes the Node project, its direct dependencies (`express`, `cors`, `mysql2`), and npm scripts such as `npm start`. `npm install` uses it to install packages. The lockfile records exact resolved versions. `npm start` executes `node server.js`; running `node server.js` directly starts the same backend.

### 22. What is the difference between the app port and the database port?

The web server listens on port `3000` by default (or `PORT`), and the browser connects to it over HTTP. MySQL listens on port `3306` by default (or `DB_PORT`), and only the Node process connects to that database endpoint. They are separate services.

### 23. Is the application using HTTP or HTTPS?

The local development app uses HTTP, for example `http://localhost:3000/`. HTTPS requires TLS termination, commonly through a reverse proxy or the deployment platform. A public deployment should use HTTPS and should not rely on the local development setup for transport security.

### 24. What does the old-schema migration do?

At startup the app checks `users` columns. If it finds the previous plaintext `password` column without `passwordHash`, it adds the hash column, hashes each legacy password using a new salt, updates each row, then removes the plaintext column. Back up the database before upgrading; the MySQL account needs schema-alter permissions.

## Further improvements to discuss

This is a CRUD demonstration, not a complete production account system. A production design should add authentication and authorization, restrictive CORS settings, HTTPS, rate limiting, automated tests, structured logging, and a secrets manager. It should also define database backup/restore and schema migration procedures.
