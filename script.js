async function validatefrom(event){
    event.preventDefault();
    // console.log(document.getElementById("firstName").value);
    // console.log(document.getElementById("lastName").value);
    // console.log(document.getElementById("emailId").value);
    // console.log(document.getElementById("password").value);
    // return false;
   //alert("Form submitted successfully");

const userData ={
    firstName: document.getElementById("firstName").value,
    lastName: document.getElementById("lastName").value,
    emailId: document.getElementById("emailId").value,
    password: document.getElementById("password").value
}
console.log(userData);
try{
const response = await fetch("http://localhost:3000/register",{
    method: "POST", headers:{
        "Content-Type": "application/json"
    },
    body: JSON.stringify(userData)
})
const result = await response.json();
if (!response.ok) {
            throw new Error(result.message || "Registration failed");
        }
                console.log(result.message);

 } catch (error) {
        console.error("Registration request failed:", error);
    }
    return false;
}

async function loadUsers(){
    const usersTableBody = document.getElementById("usersTableBody");
    const usersMessage = document.getElementById("usersMessage");
    usersTableBody.replaceChildren();
    usersMessage.textContent = "Loading users...";

    try {
        const response = await fetch("http://localhost:3000/users");
        const users = await response.json();
        if (!response.ok) {
            throw new Error(users.message || "Could not retrieve users");
        }

        if (users.length === 0) {
            usersMessage.textContent = "No users found.";
            return;
        }

        users.forEach((user) => {
            const row = usersTableBody.insertRow();
            row.insertCell().textContent = user.firstName;
            row.insertCell().textContent = user.lastName;
            row.insertCell().textContent = user.emailId;
            row.insertCell().textContent = user.password;
        });
        usersMessage.textContent = "";
    } catch (error) {
        console.error("User retrieval failed:", error);
        usersMessage.textContent = error.message;
    }
}
