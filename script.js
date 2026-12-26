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