"use strict";

const crypto = require("node:crypto");
const path = require("node:path");
const express = require("express");
const cors = require("cors");
const mysql = require("mysql2");
const { promisify } = require("node:util");

const app = express();
const scrypt = promisify(crypto.scrypt);
const passwordKeyLength = 64;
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

app.use(cors());
app.use(express.json({ limit: "10kb" }));

function validateUser(body, isUpdate = false) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { error: "Request body must be a JSON object." };
    }

    const { firstName, lastName, emailId, password } = body;
    if (typeof firstName !== "string" || !firstName.trim() || firstName.trim().length > 50) {
        return { error: "First name is required and must be 50 characters or fewer." };
    }
    if (typeof lastName !== "string" || !lastName.trim() || lastName.trim().length > 50) {
        return { error: "Last name is required and must be 50 characters or fewer." };
    }
    if (typeof emailId !== "string" || emailId.trim().length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailId.trim())) {
        return { error: "Enter a valid email address (254 characters or fewer)." };
    }

    if (password === undefined && isUpdate) {
        return {
            value: {
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                emailId: emailId.trim().toLowerCase(),

            },
        };
    }
    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
        return { error: "Password must be between 8 and 128 characters." };
    }

    return {
        value: {
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            emailId: emailId.trim().toLowerCase(),
            password,
        },
    };
}

function getUserId(value) {
    if (!/^[1-9]\d*$/.test(value)) {
        return null;
    }
    const id = Number(value);
    return Number.isSafeInteger(id) ? id : null;
}

async function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const hash = await scrypt(password, salt, passwordKeyLength);
    return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

function handleDatabaseError(response, error, fallbackMessage) {
    console.error(fallbackMessage, error);
    if (error.code === "ER_DUP_ENTRY") {
        return response.status(409).json({ message: "An account with this email already exists." });
    }
    return response.status(500).json({ message: fallbackMessage });
}

async function migrateLegacyPasswords() {
    const [columns] = await db.query("SHOW COLUMNS FROM users");
    const columnNames = new Set(columns.map((column) => column.Field));

    if (!columnNames.has("passwordHash")) {
        if (!columnNames.has("password")) {
            throw new Error("The users table has no password or passwordHash column.");
        }
        await db.execute("ALTER TABLE users ADD COLUMN passwordHash VARCHAR(161) NULL");
    }

    if (columnNames.has("password")) {
        const [rows] = await db.execute("SELECT id, password, passwordHash FROM users");
        for (const user of rows) {
            if (!user.passwordHash) {
                const passwordHash = await hashPassword(String(user.password ?? ""));
                await db.execute("UPDATE users SET passwordHash = ? WHERE id = ?", [passwordHash, user.id]);
            }
        }
        await db.execute("ALTER TABLE users MODIFY COLUMN passwordHash VARCHAR(161) NOT NULL");
        await db.execute("ALTER TABLE users DROP COLUMN password");
    }
}

app.get("/", (request, response) => {
    response.sendFile(path.join(__dirname, "index.html"));
});
app.get("/script.js", (request, response) => {
    response.sendFile(path.join(__dirname, "script.js"));
});

app.post("/api/users", async (request, response) => {
    const validation = validateUser(request.body);
    if (validation.error) {
        return response.status(400).json({ message: validation.error });
    }

    try {
        const passwordHash = await hashPassword(validation.value.password);
        const [result] = await db.execute(
            "INSERT INTO users (firstName, lastName, emailId, passwordHash) VALUES (?, ?, ?, ?)",
            [validation.value.firstName, validation.value.lastName, validation.value.emailId, passwordHash],
        );
        return response.status(201).json({
            message: "Account created successfully.",
            user: {
                id: result.insertId,
                firstName: validation.value.firstName,
                lastName: validation.value.lastName,
                emailId: validation.value.emailId,
                
            },
        });
    } catch (error) {
        return handleDatabaseError(response, error, "Could not create the account.");
    }
});

app.get("/api/users", async (request, response) => {
    try {
        const [users] = await db.execute(
            "SELECT id, firstName, lastName, emailId FROM users ORDER BY id DESC",
        );
        return response.json({ users });
    } catch (error) {
        return handleDatabaseError(response, error, "Could not retrieve users.");
    }
});

app.put("/api/users/:id", async (request, response) => {
    const id = getUserId(request.params.id);
    if (id === null) {
        return response.status(400).json({ message: "User ID must be a positive integer." });
    }
    const validation = validateUser(request.body, true);
    if (validation.error) {
        return response.status(400).json({ message: validation.error });
    }

    try {
        let result;
        if (validation.value.password !== undefined) {
            const passwordHash = await hashPassword(validation.value.password);
            [result] = await db.execute(
                "UPDATE users SET firstName = ?, lastName = ?, emailId = ?, passwordHash = ? WHERE id = ?",
                [validation.value.firstName, validation.value.lastName, validation.value.emailId, passwordHash, id],
            );
        } else {
            [result] = await db.execute(
                "UPDATE users SET firstName = ?, lastName = ?, emailId = ? WHERE id = ?",
                [validation.value.firstName, validation.value.lastName, validation.value.emailId, id],
            );
        }
        if (result.affectedRows === 0) {
            const [matchingUsers] = await db.execute("SELECT id FROM users WHERE id = ?", [id]);
            if (matchingUsers.length === 0) {
                return response.status(404).json({ message: "User not found." });
            }
        }
        return response.json({ message: "User updated successfully." });
    } catch (error) {
        return handleDatabaseError(response, error, "Could not update the user.");
    }
});

app.delete("/api/users/:id", async (request, response) => {
    const id = getUserId(request.params.id);
    if (id === null) {
        return response.status(400).json({ message: "User ID must be a positive integer." });
    }

    try {
        const [result] = await db.execute("DELETE FROM users WHERE id = ?", [id]);
        if (result.affectedRows === 0) {
            return response.status(404).json({ message: "User not found." });
        }
        return response.json({ message: "User deleted successfully." });
    } catch (error) {
        return handleDatabaseError(response, error, "Could not delete the user.");
    }
});

app.use("/api", (request, response) => {
    response.status(404).json({ message: "API endpoint not found." });
});

app.use((error, request, response, next) => {
    if (response.headersSent) {
        return next(error);
    }
    console.error("Request parsing failed:", error);
    const status = error.status === 413 ? 413 : 400;
    const message = status === 413 ? "Request body is too large." : "Request body must contain valid JSON.";
    return response.status(status).json({ message });
});

async function startServer() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS users (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            firstName VARCHAR(50) NOT NULL,
            lastName VARCHAR(50) NOT NULL,
            emailId VARCHAR(254) NOT NULL UNIQUE,
            passwordHash VARCHAR(161) NOT NULL,
            createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    await migrateLegacyPasswords();

    const port = Number(process.env.PORT || 3000);
    app.listen(port, () => {
        console.log(`User registry is available at http://localhost:${port}`);
    });
}

startServer().catch((error) => {
    console.error("Could not start the server. Check that MySQL is running and the database settings are correct.", error);
    process.exitCode = 1;
});
