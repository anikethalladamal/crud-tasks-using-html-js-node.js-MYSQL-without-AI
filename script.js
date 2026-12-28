"use strict";

const userForm = document.getElementById("userForm");
const formTitle = document.getElementById("formTitle");
const formMessage = document.getElementById("formMessage");
const usersMessage = document.getElementById("usersMessage");
const usersTableBody = document.getElementById("usersTableBody");
const submitButton = document.getElementById("submitButton");
const cancelEditButton = document.getElementById("cancelEdit");
const passwordInput = document.getElementById("password");
const passwordHint = document.getElementById("passwordHint");
let editingUserId = null;
let users = [];

function showMessage(element, message, kind = "") {
    element.textContent = message;
    element.dataset.kind = kind;
}

async function requestJson(url, options = {}) {
    const response = await fetch(url, options);
    let body;

    try {
        body = await response.json();
    } catch {
        throw new Error("The server returned an invalid response. Please try again.");
    }

    if (!response.ok) {
        throw new Error(body.message || `Request failed (${response.status}).`);
    }

    return body;
}

function renderUsers() {
    usersTableBody.replaceChildren();

    if (users.length === 0) {
        const row = usersTableBody.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 4;
        cell.className = "empty";
        cell.textContent = "No users registered yet.";
        return;
    }

    users.forEach((user) => {
        const row = usersTableBody.insertRow();
        row.insertCell().textContent = user.firstName;
        row.insertCell().textContent = user.lastName;
        row.insertCell().textContent = user.emailId;
        

        const actions = row.insertCell();
        actions.className = "row-actions";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "small-button";
        editButton.textContent = "Edit";
        editButton.setAttribute("aria-label", `Edit ${user.firstName} ${user.lastName}`);
        editButton.addEventListener("click", () => startEditing(user.id));
        actions.append(editButton);

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "small-button delete";
        deleteButton.textContent = "Delete";
        deleteButton.setAttribute("aria-label", `Delete ${user.firstName} ${user.lastName}`);
        deleteButton.addEventListener("click", () => deleteUser(user));
        actions.append(deleteButton);
    });
}

async function loadUsers() {
    showMessage(usersMessage, "Loading users...");
    try {
        const result = await requestJson("/api/users");
        users = result.users;
        renderUsers();
        showMessage(usersMessage, `${users.length} ${users.length === 1 ? "user" : "users"} registered.`);
    } catch (error) {
        showMessage(usersMessage, error.message, "error");
    }
}

function resetForm() {
    editingUserId = null;
    userForm.reset();
    formTitle.textContent = "Create an account";
    submitButton.textContent = "Create account";
    cancelEditButton.hidden = true;
    passwordInput.required = true;
    passwordInput.autocomplete = "new-password";
    passwordHint.textContent = "Use at least 8 characters.";
    showMessage(formMessage, "");
}

function startEditing(userId) {
    const user = users.find((item) => item.id === userId);
    if (!user) {
        showMessage(formMessage, "That user is no longer available. Refresh the list.", "error");
        return;
    }

    editingUserId = user.id;
    document.getElementById("firstName").value = user.firstName;
    document.getElementById("lastName").value = user.lastName;
    document.getElementById("emailId").value = user.emailId;
    passwordInput.value = "";
    passwordInput.required = false;
    passwordInput.autocomplete = "new-password";
    passwordHint.textContent = "Leave blank to keep the current password.";
    formTitle.textContent = "Update user";
    submitButton.textContent = "Save changes";
    cancelEditButton.hidden = false;
    showMessage(formMessage, `Editing ${user.firstName} ${user.lastName}.`);
    document.getElementById("firstName").focus();
}

userForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage(formMessage, "");
    submitButton.disabled = true;

    const userData = {
        firstName: document.getElementById("firstName").value.trim(),
        lastName: document.getElementById("lastName").value.trim(),
        emailId: document.getElementById("emailId").value.trim(),
    };
    if (passwordInput.value) {
        userData.password = passwordInput.value;
    }

    const isEditing = editingUserId !== null;
    const url = isEditing ? `/api/users/${editingUserId}` : "/api/users";

    try {
        const result = await requestJson(url, {
            method: isEditing ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(userData),
        });
        resetForm();
        showMessage(formMessage, result.message, "success");
        await loadUsers();
    } catch (error) {
        showMessage(formMessage, error.message, "error");
    } finally {
        submitButton.disabled = false;
    }
});

async function deleteUser(user) {
    if (!window.confirm(`Delete ${user.firstName} ${user.lastName}? This cannot be undone.`)) {
        return;
    }

    showMessage(usersMessage, `Deleting ${user.firstName} ${user.lastName}...`);
    try {
        const result = await requestJson(`/api/users/${user.id}`, { method: "DELETE" });
        if (editingUserId === user.id) {
            resetForm();
        }
        await loadUsers();
        showMessage(usersMessage, result.message, "success");
    } catch (error) {
        showMessage(usersMessage, error.message, "error");
    }
}

cancelEditButton.addEventListener("click", resetForm);
document.getElementById("refreshUsers").addEventListener("click", loadUsers);
loadUsers();
