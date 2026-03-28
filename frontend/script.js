const API = "http://localhost:3000";

/* ════════════════════════════════════════
   BOOT
════════════════════════════════════════ */
const user = JSON.parse(localStorage.getItem("user"));
if (!user) { alert("Please log in first."); location.href = "login.html"; }

const userId = user.id;

// Set user chip
document.getElementById("user-name-chip").textContent = user.name;
document.getElementById("avatar-initials").textContent = user.name.charAt(0).toUpperCase();

// Load everything
loadStats();
loadTasks();
loadDistractions();
loadSessions();
loadGoals();
loadBadges();
loadWeeklyTrend();

/* ════════════════════════════════════════
   NAVIGATION
════════════════════════════════════════ */
const sectionTitles = {
    overview: "Overview", tasks: "Tasks", goals: "Goals",
    distractions: "Distractions", sessions: "Sessions", badges: "Badges"
};

function showSection(name, btn) {
    document.querySelectorAll(".page-section").forEach(s => s.classList.remove("active"));
    document.querySelectorAll(".nav-link").forEach(b => b.classList.remove("active"));
    document.getElementById("section-" + name).classList.add("active");
    if (btn) btn.classList.add("active");
    document.getElementById("section-title").textContent = sectionTitles[name] || name;
}

function toggleTheme() { document.body.classList.toggle("light"); }

function logout() {
    localStorage.removeItem("user");
    location.href = "login.html";
}

/* ════════════════════════════════════════
   STATS & CHARTS
════════════════════════════════════════ */
let doughnutChart, weeklyChart;

function loadStats() {
    fetch(`${API}/stats/${userId}`)
    .then(r => r.json())
    .then(data => {
        document.getElementById("score").textContent       = data.score;
        document.getElementById("completed").textContent   = data.completed;
        document.getElementById("task-sub").textContent    = `of ${data.total} total`;
        document.getElementById("focus-time").textContent  = Math.round(data.totalTime / 60);
        document.getElementById("distraction").textContent = data.distraction;

        // doughnut chart
        const ctx = document.getElementById("doughnutChart").getContext("2d");
        if (doughnutChart) doughnutChart.destroy();
        doughnutChart = new Chart(ctx, {
            type: "doughnut",
            data: {
                labels: ["Completed", "Pending", "Distraction (mins)"],
                datasets: [{
                    data: [data.completed, data.total - data.completed, data.distraction],
                    backgroundColor: ["#4ecb8d", "#7c6cf0", "#e85a5a"],
                    borderWidth: 0
                }]
            },
            options: {
                cutout: "70%",
                plugins: { legend: { position: "bottom", labels: { color: "#7a7891", font: { size: 11 } } } }
            }
        });
    });
}

function loadWeeklyTrend() {
    fetch(`${API}/weeklyTrend/${userId}`)
    .then(r => r.json())
    .then(rows => {
        const labels = rows.map(r => {
            const d = new Date(r.day);
            return d.toLocaleDateString("en", { weekday: "short" });
        });
        const completed  = rows.map(r => r.completed || 0);
        const focusMins  = rows.map(r => Math.round((r.focus_secs || 0) / 60));

        const ctx = document.getElementById("weeklyChart").getContext("2d");
        if (weeklyChart) weeklyChart.destroy();
        weeklyChart = new Chart(ctx, {
            type: "bar",
            data: {
                labels,
                datasets: [
                    {
                        label: "Tasks Done",
                        data: completed,
                        backgroundColor: "rgba(124,108,240,0.7)",
                        borderRadius: 6,
                        yAxisID: "y"
                    },
                    {
                        label: "Focus (min)",
                        data: focusMins,
                        type: "line",
                        borderColor: "#4ecb8d",
                        backgroundColor: "rgba(78,203,141,0.1)",
                        tension: 0.4,
                        fill: true,
                        pointRadius: 4,
                        yAxisID: "y1"
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: "#7a7891", font: { size: 11 } } } },
                scales: {
                    x:  { ticks: { color: "#7a7891" }, grid: { display: false } },
                    y:  { ticks: { color: "#7a7891" }, grid: { color: "rgba(255,255,255,0.04)" }, title: { display: true, text: "Tasks", color: "#7a7891", font: { size: 10 } } },
                    y1: { position: "right", ticks: { color: "#4ecb8d" }, grid: { display: false }, title: { display: true, text: "Focus min", color: "#4ecb8d", font: { size: 10 } } }
                }
            }
        });
    });
}

/* ════════════════════════════════════════
   TASKS
════════════════════════════════════════ */
let allTasks = [];
let currentFilter = "all";

function addTask() {
    const title    = document.getElementById("taskTitle").value.trim();
    const category = document.getElementById("taskCategory").value.trim() || "General";
    const priority = document.getElementById("taskPriority").value;
    if (!title) return alert("Enter a task title.");

    fetch(`${API}/addTask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, title, category, priority })
    })
    .then(r => r.json())
    .then(() => {
        document.getElementById("taskTitle").value = "";
        document.getElementById("taskCategory").value = "";
        loadTasks();
        loadStats();
    });
}

function loadTasks() {
    fetch(`${API}/tasks/${userId}`)
    .then(r => r.json())
    .then(data => {
        allTasks = data;
        renderTasks();
    });
}

function filterTasks(filter, btn) {
    currentFilter = filter;
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    if (btn) btn.classList.add("active");
    renderTasks();
}

function renderTasks() {
    const list = document.getElementById("taskList");
    const filtered = currentFilter === "all"
        ? allTasks
        : allTasks.filter(t => t.status === currentFilter);

    if (!filtered.length) {
        list.innerHTML = `<div class="empty">No ${currentFilter === "all" ? "" : currentFilter + " "}tasks.</div>`;
        return;
    }

    list.innerHTML = filtered.map(task => `
        <div class="task-item" id="task-${task.id}">
          <div class="task-title ${task.status === "completed" ? "done" : ""}">${task.title}</div>
          <div class="task-meta">
            <span class="pill pill-${task.priority}">${task.priority}</span>
            <span class="pill pill-${task.status}">${task.status.replace("_", " ")}</span>
            <span class="text-muted" style="font-size:0.75rem">${task.category}</span>
            ${task.duration ? `<span class="text-muted" style="font-size:0.75rem">⏱ ${Math.round(task.duration/60)}m</span>` : ""}
          </div>
          <div class="task-actions">
            ${task.status !== "completed" ? `
              <button class="btn-sm btn-ghost" onclick="setActiveTask(${task.id}, '${task.title.replace(/'/g, "\\'")}')">Focus</button>
              <button class="btn-sm btn-green"  onclick="completeTask(${task.id})">✓</button>
            ` : ""}
            <button class="btn-sm btn-danger" onclick="deleteTask(${task.id})">✕</button>
          </div>
        </div>
    `).join("");
}

function completeTask(id) {
    fetch(`${API}/updateTask/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "completed" })
    }).then(() => { loadTasks(); loadStats(); loadBadges(); });
}

function deleteTask(id) {
    if (!confirm("Delete this task?")) return;
    fetch(`${API}/deleteTask/${id}`, { method: "DELETE" })
    .then(() => { loadTasks(); loadStats(); });
}

/* ════════════════════════════════════════
   LIVE TIMER
════════════════════════════════════════ */
let timerInterval   = null;
let timerSeconds    = 0;
let activeTaskId    = null;
let activeSessionId = null;

function setActiveTask(id, title) {
    if (timerInterval) stopActiveTimer();
    activeTaskId = id;
    document.getElementById("timer-task-name").textContent = `Focusing on: ${title}`;
    document.getElementById("startBtn").disabled = false;
    // switch to overview tab to show timer
    showSection("overview", document.querySelector('.nav-link'));
}

function startActiveTimer() {
    if (!activeTaskId) return alert("Select a task to focus on (click 'Focus' in the Tasks tab).");
    if (timerInterval) return;

    fetch(`${API}/startTask/${activeTaskId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId })
    })
    .then(r => r.json())
    .then(data => {
        activeSessionId = data.session_id;
        timerSeconds = 0;
        document.getElementById("startBtn").disabled = true;
        document.getElementById("stopBtn").disabled = false;

        timerInterval = setInterval(() => {
            timerSeconds++;
            const h = String(Math.floor(timerSeconds / 3600)).padStart(2, "0");
            const m = String(Math.floor((timerSeconds % 3600) / 60)).padStart(2, "0");
            const s = String(timerSeconds % 60).padStart(2, "0");
            document.getElementById("live-timer").textContent = `${h}:${m}:${s}`;
        }, 1000);
    });
}

function stopActiveTimer() {
    if (!timerInterval) return;
    clearInterval(timerInterval);
    timerInterval = null;

    fetch(`${API}/stopTask/${activeTaskId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: activeSessionId })
    })
    .then(() => {
        document.getElementById("startBtn").disabled = false;
        document.getElementById("stopBtn").disabled  = true;
        loadStats();
        loadSessions();
        loadWeeklyTrend();
    });
}

/* ════════════════════════════════════════
   DISTRACTIONS
════════════════════════════════════════ */
function addDistraction() {
    const type     = document.getElementById("distType").value.trim();
    const minutes  = parseInt(document.getElementById("distMinutes").value);
    const severity = document.getElementById("distSeverity").value;
    if (!type || !minutes) return alert("Fill in type and minutes.");

    fetch(`${API}/addDistraction`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, type, minutes, severity })
    })
    .then(() => {
        document.getElementById("distType").value = "";
        document.getElementById("distMinutes").value = "";
        loadDistractions();
        loadStats();
        loadGoals();
    });
}

function loadDistractions() {
    fetch(`${API}/distractions/${userId}`)
    .then(r => r.json())
    .then(data => {
        const list = document.getElementById("distractionList");
        if (!data.length) {
            list.innerHTML = "<div class='empty'>No distractions logged. 🎉</div>";
            return;
        }
        list.innerHTML = data.map(d => `
            <div class="distraction-item">
              <span class="sev-dot sev-${d.severity}"></span>
              <span class="distraction-type">${d.type}</span>
              <span class="distraction-mins">${d.minutes} min</span>
              <span class="text-muted" style="font-size:0.75rem">${d.date}</span>
            </div>
        `).join("");
    });
}

/* ════════════════════════════════════════
   GOALS
════════════════════════════════════════ */
function addGoal() {
    const title        = document.getElementById("goalTitle").value.trim();
    const target_value = parseInt(document.getElementById("goalTarget").value);
    const goal_type    = document.getElementById("goalType").value;
    const period       = document.getElementById("goalPeriod").value;
    if (!title || !target_value) return alert("Fill in goal title and target.");

    fetch(`${API}/addGoal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, title, target_value, goal_type, period })
    })
    .then(r => r.json())
    .then(() => {
        document.getElementById("goalTitle").value  = "";
        document.getElementById("goalTarget").value = "";
        loadGoals();
    });
}

function loadGoals() {
    fetch(`${API}/goals/${userId}`)
    .then(r => r.json())
    .then(data => {
        const list = document.getElementById("goalList");
        if (!data.length) {
            list.innerHTML = "<div class='empty'>No goals set yet.</div>";
            return;
        }

        list.innerHTML = data.map(goal => {
            const pct     = Math.min(Math.round((goal.current / goal.target_value) * 100), 100);
            const done    = pct >= 100;
            const fillCls = goal.goal_type === "distraction_limit"
                ? (pct >= 80 ? "fill-red" : "fill-green")
                : (done ? "fill-green" : "");
            return `
                <div class="goal-item">
                  <div class="goal-header">
                    <span class="goal-title">${goal.title}${done ? " ✓" : ""}</span>
                    <div style="display:flex;gap:0.75rem;align-items:center">
                      <span class="goal-pct">${goal.current} / ${goal.target_value} — ${pct}%</span>
                      <button class="btn-sm btn-danger" onclick="deleteGoal(${goal.id})">✕</button>
                    </div>
                  </div>
                  <div class="progress-bar">
                    <div class="progress-fill ${fillCls}" style="width:${pct}%"></div>
                  </div>
                  <span class="text-muted" style="font-size:0.75rem">${goal.goal_type.replace("_", " ")} · ${goal.period}</span>
                </div>
            `;
        }).join("");
    });
}

function deleteGoal(id) {
    fetch(`${API}/deleteGoal/${id}`, { method: "DELETE" })
    .then(() => loadGoals());
}

/* ════════════════════════════════════════
   SESSIONS
════════════════════════════════════════ */
function loadSessions() {
    fetch(`${API}/sessions/${userId}`)
    .then(r => r.json())
    .then(data => {
        const list = document.getElementById("sessionList");
        if (!data.length) {
            list.innerHTML = "<div class='empty'>No sessions recorded yet.</div>";
            return;
        }
        list.innerHTML = data.map(s => {
            const dur  = s.duration_seconds ? `${Math.round(s.duration_seconds / 60)}m` : "–";
            const time = new Date(s.started_at).toLocaleString("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
            return `
                <div class="session-item">
                  <span class="session-task">${s.task_title || "Free session"}</span>
                  <span class="session-dur">${dur}</span>
                  <span class="session-time">${time}</span>
                </div>
            `;
        }).join("");
    });
}

/* ════════════════════════════════════════
   BADGES
════════════════════════════════════════ */
const BADGE_ICONS = {
    "First Task":  "🏅",
    "Task Master": "🥇",
    "default":     "✦"
};

function loadBadges() {
    fetch(`${API}/badges/${userId}`)
    .then(r => r.json())
    .then(data => {
        const list = document.getElementById("badgeList");
        if (!data.length) {
            list.innerHTML = "<div class='empty'>Complete tasks to earn badges!</div>";
            return;
        }
        list.innerHTML = data.map(b => `
            <div class="badge-item">
              <span class="badge-icon">${BADGE_ICONS[b.badge_name] || BADGE_ICONS["default"]}</span>
              <div>
                <div class="badge-name">${b.badge_name}</div>
                <div class="badge-desc">${b.description}</div>
              </div>
            </div>
        `).join("");
    });
}
