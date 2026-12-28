# Database Guide

This document describes the MySQL setup, schema, query patterns, CRUD data flow, and legacy password migration for the User Registry app. The backend uses the `mysql2` package's promise-based connection pool.

## 1. Create the database

Start MySQL, connect with an account that can create a database, then execute:

```sql
CREATE DATABASE crud_tasks
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;
```

`utf8mb4` supports the full Unicode character set. Select this database in MySQL Workbench or a CLI client to inspect it:

```sql
USE crud_tasks;
SHOW TABLES;
```

The app expects MySQL to be reachable at `DB_HOST:DB_PORT` (`localhost:3306` by default), with the user/password in `DB_USER` and `DB_PASSWORD`. `DB_NAME` defaults to `crud_tasks`. Set these environment variables before starting `node server.js`.

## 2. Schema created by the application

At startup, `server.js` executes `CREATE TABLE IF NOT EXISTS`. The equivalent SQL is:

```sql
CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    firstName VARCHAR(50) NOT NULL,
    lastName VARCHAR(50) NOT NULL,
    emailId VARCHAR(254) NOT NULL UNIQUE,
    passwordHash VARCHAR(161) NOT NULL,
    createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

| Column | Type | Purpose |
| --- | --- | --- |
| `id` | `INT UNSIGNED` | Automatically generated primary key used in API URLs |
| `firstName` | `VARCHAR(50)` | Required first name |
| `lastName` | `VARCHAR(50)` | Required last name |
| `emailId` | `VARCHAR(254)` | Required normalized email; unique constraint prevents duplicate accounts |
| `passwordHash` | `VARCHAR(161)` | Salt and scrypt hash encoded as `saltHex:hashHex` |
| `createdAt` | `TIMESTAMP` | Database-generated insertion time |

`NOT NULL` enforces required values at the database layer. The unique constraint is the authoritative duplicate-email check when concurrent requests race. `InnoDB` provides transactional storage and `utf8mb4` handles international text.

To inspect the installed schema and records:

```sql
SHOW CREATE TABLE users;
DESCRIBE users;
SELECT id, firstName, lastName, emailId
FROM users
ORDER BY id DESC;
```

Do not select or expose `passwordHash` in application list responses.

The table definition above is used when the table is newly created. The legacy-password migration below changes the password storage but does not rebuild every existing column. For example, an upgraded table from the earlier app may keep `VARCHAR(255)` name/email columns and may not have `createdAt`. `SHOW CREATE TABLE users` reports the actual schema in your database.

## 3. How Node connects to MySQL

The server creates a connection pool, then uses its promise API:

```js
const database = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "crud_tasks",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
});
const db = database.promise();
```

A pool reuses database connections across HTTP requests instead of opening a new connection per operation. Calls such as `db.execute(sql, values)` return a promise; `await` receives the query result. Parameter markers (`?`) keep SQL structure separate from user-provided values.

## 4. CRUD SQL and how each operation works

### Create — `POST /api/users`

After server validation, Node hashes the password and inserts the normalized fields:

```sql
INSERT INTO users (firstName, lastName, emailId, passwordHash)
VALUES (?, ?, ?, ?);
```

The four values are supplied in order as an array to `db.execute`. The database returns the auto-generated `insertId`. The HTTP response contains the ID, first name, last name, and email only—not the plaintext password or hash.

### Read — `GET /api/users`

```sql
SELECT id, firstName, lastName, emailId
FROM users
ORDER BY id DESC;
```

The explicit column list is intentional: it prevents password hashes from being returned to the browser. The newest IDs appear first. The endpoint wraps rows in a JSON object with a `users` property.

### Update — `PUT /api/users/:id`

The API validates that the path ID is a positive safe integer. If the request has no password, the backend leaves the stored hash as-is:

```sql
UPDATE users
SET firstName = ?, lastName = ?, emailId = ?
WHERE id = ?;
```

If a new password is provided, the backend hashes it first and includes the new hash:

```sql
UPDATE users
SET firstName = ?, lastName = ?, emailId = ?, passwordHash = ?
WHERE id = ?;
```

After an update, `affectedRows` may be zero either because the ID does not exist or because supplied values were identical. The code queries by ID in that case: no matching row returns HTTP `404`; an existing unchanged row counts as a successful update.

### Delete — `DELETE /api/users/:id`

```sql
DELETE FROM users
WHERE id = ?;
```

The app checks `affectedRows`: zero means there was no matching user and returns `404`; otherwise the API returns a success message. The UI asks for confirmation before making the request.

## 5. Parameterized queries and error handling

The SQL statements use placeholders and separately supplied values:

```js
await db.execute(
    "SELECT id, firstName, lastName, emailId FROM users ORDER BY id DESC",
);
```

And for a row-specific query:

```js
await db.execute(
    "DELETE FROM users WHERE id = ?",
    [id],
);
```

Do not build SQL by concatenating form input into a query string. Parameterized execution separates data from SQL syntax and mitigates SQL injection. Validation remains necessary for correctness, and database constraints remain necessary for integrity.

The application maps a unique-key violation (`ER_DUP_ENTRY`) to HTTP `409 Conflict`. It returns `400` for invalid input, `404` when a requested row is missing, and `500` for unexpected database failures. Detailed errors are logged by Node; API responses use a safe message.

## 6. Startup schema creation and legacy password migration

At startup, the server first creates the current table if it does not exist, then examines existing `users` columns with:

```sql
SHOW COLUMNS FROM users;
```

For the earlier version's schema, which has a plaintext `password` column and no `passwordHash`, the migration:

1. Adds `passwordHash VARCHAR(161) NULL`.
2. Selects legacy IDs, password values, and any hash already present:

   ```sql
   SELECT id, password, passwordHash FROM users;
   ```

3. Loops through rows without a hash, calculates a random salt and `scrypt` password hash in Node.js, and updates each row:

   ```sql
   UPDATE users SET passwordHash = ? WHERE id = ?;
   ```

4. Marks `passwordHash` not nullable and drops the old plaintext column:

   ```sql
   ALTER TABLE users MODIFY COLUMN passwordHash VARCHAR(161) NOT NULL;
   ALTER TABLE users DROP COLUMN password;
   ```

Back up the database before the first startup after upgrading. The MySQL account must have permission to alter the table. The migration is specifically for the old `password` column; it does not attempt to infer or convert arbitrary custom schemas.

## 7. Password storage format

`crypto.scrypt` derives a 64-byte key using a new cryptographically random 16-byte salt for each password. Both are stored as hexadecimal text separated by a colon:

```text
<32-character-salt-hex>:<128-character-derived-key-hex>
```

That is 161 characters including the colon. This is a one-way password hash, not reversible encryption. The current app does not implement login or password verification; do not treat password hashing as a substitute for authentication, authorization, backups, or HTTPS.

## 8. Manual database verification

After creating a user through the UI or API, inspect only non-sensitive columns:

```sql
SELECT id, firstName, lastName, emailId
FROM users
ORDER BY id DESC;
```

Confirm the plaintext column is no longer present:

```sql
SHOW COLUMNS FROM users;
```

For app use, prefer the Node API rather than editing rows manually. Direct SQL changes can bypass API validation and application behavior.
