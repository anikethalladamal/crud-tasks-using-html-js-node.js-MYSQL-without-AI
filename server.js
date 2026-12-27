const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());
const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "",
    database: "crud_tasks"
});

db.connect((error)=>{
    if(error) throw error;
    console.log("connected to MySQL")
})

app.post("/register", (request, response)=>{
    const {firstName, lastName, emailId, password} = request.body;
      // console.log(request.body);
    const insSql="INSERT INTO users (firstName, lastName, emailId, password) VALUES (?,?,?,?)";
    db.query(insSql, [firstName, lastName, emailId, password], (error, result)=>{
        if(error) {
            console.error(error);
            return response.status(500).json({
                message:"Database error"
            });
        }
        response.json({
            message:"User registered successfully" 
        });
    });
})

app.get("/users", (request, response)=>{
    const selectSql = "SELECT firstName, lastName, emailId FROM users";
    db.query(selectSql, (error, rows)=>{
        if(error) {
            console.error(error);
            return response.status(500).json({
                message:"Could not retrieve users"
            });
        }
        response.json(rows);
    });
})

app.listen(3000, ()=>{
    console.log("Server running on http://localhost:3000");

})
