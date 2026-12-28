# User Registry CRUD

A single-page CRUD (Create, Read, Update, Delete) application using HTML/CSS and browser JavaScript, Node.js with Express, and MySQL through `mysql2`. It also uses the `cors` middleware. The Express server serves the page and its API; normal use stays on one page without redirects.

## Contents

- [Requirements and setup](#requirements-and-setup)
- [How the application runs](#how-the-application-runs)
- [Project files and package.json](#project-files-and-packagejson)
- [How form data flows through the app](#how-form-data-flows-through-the-app)
- [Frontend capture and validation](#frontend-capture-and-validation)
- [Backend API and validation](#backend-api-and-validation)
- [Conditions, loops, and asynchronous work](#conditions-loops-and-asynchronous-work)
- [API reference](#api-reference)
- [Database](#database)
- [Important behavior and production notes](#important-behavior-and-production-notes)

## Requirements and setup

- Node.js 18 or newer
- MySQL 8 or a compatible MySQL server

1. Start MySQL and create the application database. The server creates the `users` table when it starts.

   ```sql
   CREATE DATABASE crud_tasks
       CHARACTER SET utf8mb4
       COLLATE utf8mb4_unicode_ci;
   ```

2. Open a terminal in the project directory and install packages:

   ```powershell
   npm install
   ```

3. If MySQL does not use the defaults, configure the connection in PowerShell before starting Node:

   ```powershell
   $env:DB_HOST = "localhost"
   $env:DB_PORT = "3306"
   $env:DB_USER = "root"
   $env:DB_PASSWORD = "your-mysql-password"
   $env:DB_NAME = "crud_tasks"
   ```

   Defaults are host `localhost`, port `3306`, user `root`, empty password, and database `crud_tasks`. Do not commit real credentials.

4. Start the server:

   ```powershell
   node server.js
   ```

   Or use the npm script:

   ```powershell
   npm start
   ```

5. Keep the Node terminal running and open **http://localhost:3000/** in a browser. Press `Ctrl+C` in that terminal to stop the server. Set a `PORT` environment variable before startup to use another web-server port:

   ```powershell
   $env:PORT = "3100"
   node server.js
   ```

   Then visit `http://localhost:3100/`. Do not open `index.html` using a `file://` URL: the application page and API are provided by the Node server.

## How the application runs

`server.js` is the backend entry point. When it starts, it creates a MySQL connection pool, ensures the database table exists, migrates the old password column if necessary, and then listens for HTTP requests.

```text
Browser
  GET /                 -> Node.js + Express serves index.html
  GET /script.js        -> Express serves the browser JavaScript
  GET/POST/PUT/DELETE   -> Express API routes
                              |
                              v
                         mysql2 pool -> MySQL database
```

- **Protocol:** The local server uses HTTP, not HTTPS: for example, `http://localhost:3000/`. HTTP is the application protocol between the browser and Express. `mysql2` connects from Node to MySQL separately using the configured database host and port.
- **Port:** The web server defaults to TCP port `3000`; `PORT` changes it. MySQL defaults to TCP port `3306`; `DB_PORT` changes it. These are separate services and separate ports.
- **Same-page behavior:** The browser uses `fetch()` against relative API paths such as `/api/users`. CRUD operations update the form/table without navigating to a different page.
- **CORS:** Express registers `cors()` middleware. It permits cross-origin browser clients if the frontend is hosted separately. The included app itself is same-origin when opened through this server and does not need CORS for its own requests.
- **HTTP versus HTTPS:** HTTP is convenient for local development. For public deployment, serve HTTPS through a properly configured TLS reverse proxy or hosting platform; do not expose this development configuration directly to the internet.

## Project files and `package.json`

| File | Responsibility |
| --- | --- |
| `index.html` | Single-page form, table, and responsive styling |
| `script.js` | Captures form input, validates through browser controls, calls APIs, and renders results |
| `server.js` | Express server, JSON parsing, API validation, password hashing, and MySQL queries |
| `package.json` | Project metadata, dependencies, and npm scripts |
| `package-lock.json` | Exact dependency versions for repeatable installs |
| `DATABASE.md` | Database schema, setup, CRUD statements, and legacy migration |
| `INTERVIEW_QUESTIONS.md` | Full-stack CRUD interview questions and answers |

`package.json` is the Node/npm project manifest. It identifies the app, declares the packages that must be installed (`express`, `cors`, and `mysql2`), and defines commands such as `"start": "node server.js"`. Running `npm install` reads the dependency list; `npm start` runs the start script. `package-lock.json` records resolved versions so developers and deployment environments install a consistent dependency tree. `node server.js` starts the same backend without using the npm script.

The current `"main"` field points to `script.js`; it is package metadata and does not start the web server. The server startup command is controlled by the `"start"` script and the `server.js` entry point.

## How form data flows through the app

1. The person types into the labeled fields in `index.html`. The browser holds the current text in the input elements.
2. On submit, `script.js` handles the form's `submit` event and calls `event.preventDefault()`. This prevents a normal form POST/navigation and keeps the user on `index.html`.
3. JavaScript reads the input `.value`s, trims the names and email, and builds a JavaScript object. It serializes that object with `JSON.stringify`.
4. `fetch()` sends an HTTP request with `Content-Type: application/json` to the matching Express route.
5. `express.json()` parses a JSON request body into `request.body`. The route calls `validateUser()` and rejects invalid data before querying MySQL.
6. For create or a password change, Node generates a random salt and uses `crypto.scrypt` to derive a password hash. The plaintext password is not written to MySQL.
7. `mysql2` executes a parameterized SQL query. The database enforces its unique email constraint as a final integrity check.
8. Express returns JSON and an appropriate HTTP status. The browser checks the status and response body, shows errors or success, and reloads the table through `GET /api/users`.

The frontend state is limited to the currently loaded `users` array and `editingUserId`; MySQL is the persistent source of truth. Passwords and password hashes are intentionally excluded from list and create responses.

## Frontend capture and validation

The form uses HTML validation as the first user-facing check. For example:

```html
<input id="firstName" type="text" maxlength="50" required>
<input id="emailId" type="email" maxlength="254" required>
<input id="password" type="password" minlength="8" maxlength="128" required>
```

These attributes provide required-field, email-type, and length validation in supporting browsers. When editing an account, JavaScript turns off the password field's `required` state because the user may leave the password unchanged.

The submit handler prevents a page reload, gathers the values, and sends JSON:

```js
userForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const userData = {
        firstName: document.getElementById("firstName").value.trim(),
        lastName: document.getElementById("lastName").value.trim(),
        emailId: document.getElementById("emailId").value.trim(),
    };
    if (passwordInput.value) {
        userData.password = passwordInput.value;
    }

    const response = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userData),
    });
});
```

The real handler also checks response status, displays server messages, disables the submit button while the request is in progress, and refreshes the list on success. The backend repeats validation because browser checks can be bypassed by direct HTTP requests.

The user table is built with DOM methods and `textContent` rather than interpolating user-controlled values into HTML. This treats names and emails as text instead of executable markup.

## Backend API and validation

The server installs middleware before the route handlers:

```js
app.use(cors());
app.use(express.json({ limit: "10kb" }));
```

`cors()` adds CORS response headers. `express.json()` parses JSON request bodies and limits their size. A later error handler turns malformed JSON and oversized body errors into JSON responses.

The backend validates that the body is an object; names are non-empty strings no longer than 50 characters; and email is an address-like string no longer than 254 characters. Names are trimmed, and email is trimmed and converted to lowercase. Passwords on create must be 8–128 characters. On update, an omitted password means “keep the existing password”; a supplied password must meet the same length rule.

```js
const validation = validateUser(request.body);
if (validation.error) {
    return response.status(400).json({ message: validation.error });
}
```

For database operations, the server uses `mysql2` promise APIs and parameter placeholders (`?`). Values are passed separately from the SQL text, which avoids building SQL statements from untrusted input:

```js
await db.execute(
    "INSERT INTO users (firstName, lastName, emailId, passwordHash) VALUES (?, ?, ?, ?)",
    [firstName, lastName, emailId, passwordHash],
);
```

Email uniqueness is checked by MySQL. A duplicate-key error becomes HTTP `409 Conflict`; malformed inputs return `400`; missing user IDs return `404`; and unexpected database failures return `500` with a safe message while the server logs the underlying error.

## Conditions, loops, and asynchronous work

- **Create versus update:** `editingUserId !== null` selects `PUT /api/users/:id`; otherwise the form uses `POST /api/users`.
- **Optional password:** `if (passwordInput.value)` only includes the password when the user entered a new one. On the backend `password === undefined && isUpdate` selects the name/email-only SQL update.
- **Validation branches:** Each invalid field returns an error before data reaches the database. `getUserId()` uses a regular expression and safe-integer check to reject malformed IDs.
- **Empty list:** `renderUsers()` checks `users.length === 0`; if empty it displays one placeholder row. Otherwise the `users.forEach(...)` loop creates a row per user and adds Edit/Delete buttons.
- **Legacy migration loop:** On startup, `migrateLegacyPasswords()` iterates old rows. It hashes each existing plaintext password that has no hash yet, updates its row, then removes the old column after processing.
- **`async`/`await`:** Browser `fetch()` and database calls are asynchronous. `await` waits for each required step without blocking the JavaScript event loop. `try/catch` turns network or database errors into visible JSON messages, and `finally` re-enables the submit button.
- **Delete confirmation:** The browser calls `window.confirm()` before sending `DELETE`; declining it returns without contacting the API.

## API reference

All routes are served by the same Express server and return JSON for API calls.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/users` | Create/register a user |
| `GET` | `/api/users` | Retrieve all users |
| `PUT` | `/api/users/:id` | Update a user's name/email and optionally password |
| `DELETE` | `/api/users/:id` | Delete a user |

Example create request:

```http
POST /api/users
Content-Type: application/json

{
  "firstName": "Ada",
  "lastName": "Lovelace",
  "emailId": "ada@example.com",
  "password": "a-long-example-password"
}
```

Example list response (password data is excluded):

```json
{
  "users": [
    { "id": 1, "firstName": "Ada", "lastName": "Lovelace", "emailId": "ada@example.com" }
  ]
}
```

For an update that keeps the password, omit the `password` property. To change it, send a new password value. API failures have a JSON `message` property, and the frontend displays that message.

## Database

The database setup, full schema explanation, SQL for each CRUD operation, parameter behavior, and startup migration are documented separately in [DATABASE.md](./DATABASE.md). The principal `users` table stores a unique email and a salted password hash, never a plaintext password.

## Important behavior and production notes

- Back up the database before upgrading an existing deployment. On startup, the app recognizes the old `password` column, hashes legacy values, and then drops that plaintext column. The MySQL account needs table create/alter permissions for setup and migration.
- The server creates the table but does not create the MySQL database itself; create the database once in MySQL as shown above.
- The included app has no authentication or authorization layer. Do not expose user-management routes publicly without adding appropriate access control.
- CORS is currently enabled for all origins by `cors()`. Restrict allowed origins if deploying an API separately from its frontend.
- Use HTTPS for deployed traffic, strong database credentials, least-privilege database access, and a secure secrets-management mechanism in production.
- The `npm test` script in this starter currently reports that no test is configured. The CRUD API was manually exercised during development; this is not a substitute for an automated test suite.
