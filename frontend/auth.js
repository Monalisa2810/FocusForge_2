const API = "http://localhost:3000";

function register() {
    const name     = document.getElementById("name").value.trim();
    const email    = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!name || !email || !password) return alert("Please fill in all fields.");

    fetch(`${API}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password })
    })
    .then(r => r.json())
    .then(data => {
        if (data.success) {
            alert("Account created! Please log in.");
            window.location.href = "login.html";
        } else {
            alert(data.message || "Registration failed.");
        }
    })
    .catch(() => alert("Server not reachable. Is the backend running?"));
}

function login() {
    const email    = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!email || !password) return alert("Please enter your email and password.");

    fetch(`${API}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
    })
    .then(r => r.json())
    .then(data => {
        if (data.success) {
            localStorage.setItem("user", JSON.stringify(data.user));
            window.location.href = data.user.role === "admin" ? "admin.html" : "user.html";
        } else {
            alert(data.message || "Invalid credentials.");
        }
    })
    .catch(() => alert("Server not reachable. Is the backend running?"));
}
