const API = "http://localhost:3000";

const adminUser = JSON.parse(localStorage.getItem("user"));
if (!adminUser || adminUser.role !== "admin") {
    alert("Admin access only.");
    location.href = "login.html";
}

/* ════════════ navigation ════════════ */
const adminTitles = { users: "Users", tasks: "All Tasks", analytics: "Analytics", distractions: "Distractions" };

function showAdminSection(name, btn) {
    document.querySelectorAll(".page-section").forEach(s => s.classList.remove("active"));
    document.querySelectorAll(".nav-link").forEach(b => b.classList.remove("active"));
    document.getElementById("admin-section-" + name).classList.add("active");
    if (btn) btn.classList.add("active");
    document.getElementById("admin-section-title").textContent = adminTitles[name];
}

function toggleTheme() { document.body.classList.toggle("light"); }
function logout() { localStorage.removeItem("user"); location.href = "login.html"; }

/* ════════════ search ════════════ */
function onSearch() {
    const q = document.getElementById("searchInput").value.toLowerCase();
    document.querySelectorAll(".data-table tbody tr").forEach(row => {
        row.style.display = row.textContent.toLowerCase().includes(q) ? "" : "none";
    });
}

/* ════════════ users ════════════ */
function loadUsers() {
    fetch(`${API}/users`)
    .then(r => r.json())
    .then(data => {
        document.getElementById("user-count").textContent = `${data.length} total`;
        document.getElementById("userRows").innerHTML = data.map(u => `
            <tr>
              <td>${u.id}</td>
              <td>${u.name}</td>
              <td>${u.email}</td>
              <td><span class="pill ${u.role === 'admin' ? 'pill-high' : 'pill-low'}">${u.role}</span></td>
              <td>${new Date(u.created_at).toLocaleDateString()}</td>
            </tr>
        `).join("");
    });
}

/* ════════════ all tasks ════════════ */
function loadAllTasks() {
    fetch(`${API}/allTasks`)
    .then(r => r.json())
    .then(data => {
        document.getElementById("task-count").textContent = `${data.length} total`;
        document.getElementById("taskRows").innerHTML = data.map(t => `
            <tr>
              <td>${t.user_name}</td>
              <td>${t.title}</td>
              <td>${t.category}</td>
              <td><span class="pill pill-${t.priority}">${t.priority}</span></td>
              <td><span class="pill pill-${t.status}">${t.status.replace("_"," ")}</span></td>
              <td>${t.duration ? Math.round(t.duration/60)+"m" : "—"}</td>
            </tr>
        `).join("");
    });
}

/* ════════════ analytics ════════════ */
let adminBarChart, adminScatterChart;

function loadAnalytics() {
    fetch(`${API}/adminStats`)
    .then(r => r.json())
    .then(data => {
        // stat cards
        const totalUsers    = data.length;
        const totalTasks    = data.reduce((s, d) => s + (d.total_tasks || 0), 0);
        const totalDone     = data.reduce((s, d) => s + (d.completed_tasks || 0), 0);
        const totalFocusMin = Math.round(data.reduce((s, d) => s + (d.total_focus_secs || 0), 0) / 60);

        document.getElementById("adminStatCards").innerHTML = `
            <div class="stat-card" style="--accent-color:var(--accent)">
              <div class="label">Active Users</div>
              <div class="value">${totalUsers}</div>
            </div>
            <div class="stat-card" style="--accent-color:var(--green)">
              <div class="label">Tasks Completed</div>
              <div class="value">${totalDone}</div>
              <div class="sub">of ${totalTasks} total</div>
            </div>
            <div class="stat-card" style="--accent-color:var(--amber)">
              <div class="label">Total Focus</div>
              <div class="value">${totalFocusMin}</div>
              <div class="sub">minutes across all users</div>
            </div>
            <div class="stat-card" style="--accent-color:var(--red)">
              <div class="label">Avg Completion</div>
              <div class="value">${totalTasks ? Math.round((totalDone/totalTasks)*100) : 0}%</div>
            </div>
        `;

        // bar chart
        const names  = data.map(d => d.name);
        const scores = data.map(d => d.total_tasks ? Math.round((d.completed_tasks / d.total_tasks) * 100) : 0);
        const focus  = data.map(d => Math.round((d.total_focus_secs || 0) / 60));

        const barCtx = document.getElementById("adminBarChart").getContext("2d");
        if (adminBarChart) adminBarChart.destroy();
        adminBarChart = new Chart(barCtx, {
            type: "bar",
            data: {
                labels: names,
                datasets: [{
                    label: "Completion %",
                    data: scores,
                    backgroundColor: "rgba(124,108,240,0.75)",
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: "#7a7891" } } },
                scales: {
                    x: { ticks: { color: "#7a7891" }, grid: { display: false } },
                    y: { ticks: { color: "#7a7891" }, grid: { color: "rgba(255,255,255,0.04)" }, max: 100 }
                }
            }
        });

        // scatter: focus time vs distraction
        const scatter = data.map(d => ({
            x: Math.round((d.total_focus_secs || 0) / 60),
            y: d.total_distraction_mins || 0,
            label: d.name
        }));

        const scatterCtx = document.getElementById("adminScatterChart").getContext("2d");
        if (adminScatterChart) adminScatterChart.destroy();
        adminScatterChart = new Chart(scatterCtx, {
            type: "scatter",
            data: {
                datasets: [{
                    label: "Users",
                    data: scatter,
                    backgroundColor: "rgba(78,203,141,0.7)",
                    pointRadius: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { ticks: { color: "#7a7891" }, grid: { color: "rgba(255,255,255,0.04)" }, title: { display: true, text: "Focus (min)", color: "#7a7891" } },
                    y: { ticks: { color: "#7a7891" }, grid: { color: "rgba(255,255,255,0.04)" }, title: { display: true, text: "Distraction (min)", color: "#7a7891" } }
                }
            }
        });
    });
}

/* ════════════ distraction types ════════════ */
let distPieChart;

function loadDistractionTypes() {
    fetch(`${API}/adminDistractionTypes`)
    .then(r => r.json())
    .then(data => {
        const labels = data.map(d => d.type);
        const vals   = data.map(d => d.total_mins);

        document.getElementById("distRows").innerHTML = data.map(d => `
            <tr><td>${d.type}</td><td>${d.total_mins} min</td></tr>
        `).join("") || "<tr><td colspan='2' class='empty'>No data yet.</td></tr>";

        const pieCtx = document.getElementById("distPieChart").getContext("2d");
        if (distPieChart) distPieChart.destroy();
        distPieChart = new Chart(pieCtx, {
            type: "doughnut",
            data: {
                labels,
                datasets: [{
                    data: vals,
                    backgroundColor: ["#7c6cf0","#e87c5a","#4ecb8d","#f0ac4e","#e85a5a","#a0e8af","#8be0e8","#f5c6a0"],
                    borderWidth: 0
                }]
            },
            options: {
                cutout: "60%",
                plugins: { legend: { position: "bottom", labels: { color: "#7a7891", font: { size: 11 } } } }
            }
        });
    });
}

/* ════════════ boot ════════════ */
loadUsers();
loadAllTasks();
loadAnalytics();
loadDistractionTypes();
