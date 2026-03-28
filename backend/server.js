const express = require('express');
const cors    = require('cors');
const multer  = require('multer');
const pdf     = require('pdf-parse');
const fs      = require('fs');
const db      = require('./db');

const app    = express();
const upload = multer({ dest: 'uploads/' });

app.use(cors());
app.use(express.json());

/* ════════════════════════════════════════════════
   AUTH
════════════════════════════════════════════════ */

app.post('/register', (req, res) => {
    const { name, email, password } = req.body;
    db.query(
        'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
        [name, email, password],
        (err) => {
            if (err) return res.status(409).json({ success: false, message: 'Email already exists' });
            res.json({ success: true, message: 'Registered successfully' });
        }
    );
});

app.post('/login', (req, res) => {
    const { email, password } = req.body;
    db.query(
        'SELECT id, name, email, role FROM users WHERE email=? AND password=?',
        [email, password],
        (err, result) => {
            if (result && result.length > 0) {
                res.json({ success: true, user: result[0] });
            } else {
                res.json({ success: false, message: 'Invalid credentials' });
            }
        }
    );
});

/* ════════════════════════════════════════════════
   TASKS
════════════════════════════════════════════════ */

app.post('/addTask', (req, res) => {
    const { user_id, title, category = 'General', priority = 'medium' } = req.body;
    db.query(
        'INSERT INTO tasks (user_id, title, category, priority, status) VALUES (?, ?, ?, ?, "pending")',
        [user_id, title, category, priority],
        (err, result) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true, id: result.insertId });
        }
    );
});

app.get('/tasks/:userId', (req, res) => {
    db.query(
        'SELECT * FROM tasks WHERE user_id=? ORDER BY created_at DESC',
        [req.params.userId],
        (err, result) => res.json(result || [])
    );
});

app.put('/updateTask/:id', (req, res) => {
    const { status } = req.body;
    const validStatuses = ['pending', 'in_progress', 'completed'];
    if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Invalid status' });
    db.query(
        'UPDATE tasks SET status=? WHERE id=?',
        [status, req.params.id],
        () => res.json({ success: true })
    );
});

app.delete('/deleteTask/:id', (req, res) => {
    db.query('DELETE FROM tasks WHERE id=?', [req.params.id], () => res.json({ success: true }));
});

/* ════════════════════════════════════════════════
   TIMER  (task-level + session-level)
════════════════════════════════════════════════ */

app.put('/startTask/:id', (req, res) => {
    const taskId = req.params.id;
    const { user_id } = req.body;

    db.query('UPDATE tasks SET start_time=NOW(), status="in_progress" WHERE id=?', [taskId], () => {
        // also open a session row
        db.query(
            'INSERT INTO sessions (user_id, task_id, started_at) VALUES (?, ?, NOW())',
            [user_id, taskId],
            (err, result) => res.json({ success: true, session_id: result ? result.insertId : null })
        );
    });
});

app.put('/stopTask/:id', (req, res) => {
    const taskId = req.params.id;
    const { session_id } = req.body;

    db.query(
        `UPDATE tasks
         SET end_time=NOW(),
             duration=IFNULL(TIMESTAMPDIFF(SECOND, start_time, NOW()), 0)
         WHERE id=?`,
        [taskId],
        () => {
            if (session_id) {
                db.query(
                    `UPDATE sessions
                     SET ended_at=NOW(),
                         duration_seconds=IFNULL(TIMESTAMPDIFF(SECOND, started_at, NOW()), 0)
                     WHERE id=?`,
                    [session_id],
                    () => res.json({ success: true })
                );
            } else {
                res.json({ success: true });
            }
        }
    );
});

/* ════════════════════════════════════════════════
   DISTRACTIONS
════════════════════════════════════════════════ */

app.post('/addDistraction', (req, res) => {
    const { user_id, type, minutes, severity = 'medium' } = req.body;
    db.query(
        'INSERT INTO distractions (user_id, type, minutes, severity, date) VALUES (?, ?, ?, ?, CURDATE())',
        [user_id, type, minutes, severity],
        (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true });
        }
    );
});

app.get('/distractions/:userId', (req, res) => {
    db.query(
        'SELECT * FROM distractions WHERE user_id=? ORDER BY id DESC LIMIT 20',
        [req.params.userId],
        (err, result) => res.json(result || [])
    );
});

/* ════════════════════════════════════════════════
   GOALS
════════════════════════════════════════════════ */

app.post('/addGoal', (req, res) => {
    const { user_id, title, target_value, goal_type, period = 'weekly', deadline } = req.body;
    db.query(
        'INSERT INTO goals (user_id, title, target_value, goal_type, period, deadline) VALUES (?, ?, ?, ?, ?, ?)',
        [user_id, title, target_value, goal_type, period, deadline || null],
        (err, result) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true, id: result.insertId });
        }
    );
});

app.get('/goals/:userId', (req, res) => {
    const uid = req.params.userId;
    db.query('SELECT * FROM goals WHERE user_id=? ORDER BY created_at DESC', [uid], (err, goals) => {
        if (err || !goals) return res.json([]);
        // compute current progress for each goal
        const promises = goals.map(goal => new Promise(resolve => {
            if (goal.goal_type === 'tasks') {
                db.query(
                    'SELECT COUNT(*) AS val FROM tasks WHERE user_id=? AND status="completed"',
                    [uid], (e, r) => resolve({ ...goal, current: r[0].val })
                );
            } else if (goal.goal_type === 'focus_time') {
                db.query(
                    'SELECT IFNULL(SUM(duration),0) AS val FROM tasks WHERE user_id=?',
                    [uid], (e, r) => resolve({ ...goal, current: Math.round(r[0].val / 60) })
                );
            } else if (goal.goal_type === 'distraction_limit') {
                db.query(
                    'SELECT IFNULL(SUM(minutes),0) AS val FROM distractions WHERE user_id=?',
                    [uid], (e, r) => resolve({ ...goal, current: r[0].val })
                );
            } else {
                resolve({ ...goal, current: 0 });
            }
        }));
        Promise.all(promises).then(result => res.json(result));
    });
});

app.delete('/deleteGoal/:id', (req, res) => {
    db.query('DELETE FROM goals WHERE id=?', [req.params.id], () => res.json({ success: true }));
});

/* ════════════════════════════════════════════════
   STATS (single definition, no duplicate)
════════════════════════════════════════════════ */

app.get('/stats/:userId', (req, res) => {
    const uid = req.params.userId;

    db.query(`
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
            IFNULL(SUM(duration), 0) AS totalTime
        FROM tasks WHERE user_id=?
    `, [uid], (err, taskRow) => {
        if (err) return res.status(500).json({ error: err.message });

        db.query(
            'SELECT IFNULL(SUM(minutes),0) AS distraction FROM distractions WHERE user_id=?',
            [uid], (err2, distRow) => {
                if (err2) return res.status(500).json({ error: err2.message });

                const total       = taskRow[0].total || 0;
                const completed   = taskRow[0].completed || 0;
                const totalTime   = taskRow[0].totalTime || 0;
                const distraction = distRow[0].distraction || 0;

                let score = 0;
                if (total > 0) {
                    score = (completed / total) * 60
                          + Math.min(totalTime / 3600, 30)
                          - Math.min(distraction / 10, 20);
                    if (score < 0) score = 0;
                }

                res.json({ total, completed, totalTime, distraction, score: score.toFixed(1) });
            }
        );
    });
});

/* ════════════════════════════════════════════════
   WEEKLY TREND (last 7 days)
════════════════════════════════════════════════ */

app.get('/weeklyTrend/:userId', (req, res) => {
    const uid = req.params.userId;
    db.query(`
        SELECT
            DATE(created_at)                                              AS day,
            COUNT(*)                                                       AS total,
            SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END)          AS completed,
            IFNULL(SUM(duration), 0)                                       AS focus_secs
        FROM tasks
        WHERE user_id=? AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
        GROUP BY DATE(created_at)
        ORDER BY day ASC
    `, [uid], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows || []);
    });
});

/* ════════════════════════════════════════════════
   SESSIONS history
════════════════════════════════════════════════ */

app.get('/sessions/:userId', (req, res) => {
    db.query(`
        SELECT s.*, t.title AS task_title
        FROM sessions s
        LEFT JOIN tasks t ON s.task_id = t.id
        WHERE s.user_id=?
        ORDER BY s.started_at DESC
        LIMIT 15
    `, [req.params.userId], (err, result) => res.json(result || []));
});

/* ════════════════════════════════════════════════
   BADGES  (auto-award on fetch)
════════════════════════════════════════════════ */

app.get('/badges/:userId', (req, res) => {
    const uid = req.params.userId;

    // Check and award badge: "First Task"
    db.query(
        'SELECT COUNT(*) AS c FROM tasks WHERE user_id=? AND status="completed"',
        [uid], (err, r) => {
            const done = r[0].c;
            if (done >= 1) awardBadge(uid, 'First Task', 'Completed your first task!');
            if (done >= 10) awardBadge(uid, 'Task Master', 'Completed 10 tasks!');
        }
    );

    db.query('SELECT * FROM badges WHERE user_id=? ORDER BY earned_at DESC', [uid],
        (err, result) => res.json(result || [])
    );
});

function awardBadge(uid, name, desc) {
    db.query(
        'INSERT IGNORE INTO badges (user_id, badge_name, description) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM badges WHERE user_id=? AND badge_name=?)',
        [uid, name, desc, uid, name], () => {}
    );
}

/* ════════════════════════════════════════════════
   ADMIN ROUTES
════════════════════════════════════════════════ */

app.get('/users', (req, res) => {
    db.query('SELECT id, name, email, role, created_at FROM users', (err, r) => res.json(r || []));
});

app.get('/allTasks', (req, res) => {
    db.query(`
        SELECT t.*, u.name AS user_name
        FROM tasks t
        JOIN users u ON t.user_id = u.id
        ORDER BY t.created_at DESC
    `, (err, r) => res.json(r || []));
});

app.get('/adminStats', (req, res) => {
    db.query(`
        SELECT
            u.id,
            u.name,
            COUNT(t.id)                                                       AS total_tasks,
            SUM(CASE WHEN t.status='completed' THEN 1 ELSE 0 END)            AS completed_tasks,
            IFNULL(SUM(t.duration), 0)                                         AS total_focus_secs,
            IFNULL((SELECT SUM(d.minutes) FROM distractions d WHERE d.user_id=u.id), 0) AS total_distraction_mins
        FROM users u
        LEFT JOIN tasks t ON t.user_id = u.id
        WHERE u.role = 'user'
        GROUP BY u.id, u.name
        ORDER BY completed_tasks DESC
    `, (err, r) => res.json(r || []));
});

/* Distraction breakdown across all users for admin pie chart */
app.get('/adminDistractionTypes', (req, res) => {
    db.query(`
        SELECT type, SUM(minutes) AS total_mins
        FROM distractions
        GROUP BY type
        ORDER BY total_mins DESC
        LIMIT 8
    `, (err, r) => res.json(r || []));
});

/* ════════════════════════════════════════════════
   PDF UPLOAD & KEYWORD EXTRACTION
════════════════════════════════════════════════ */

app.post('/upload/:taskId', upload.single('file'), async (req, res) => {
    const taskId = req.params.taskId;
    try {
        const data = await pdf(fs.readFileSync(req.file.path));
        const words = data.text.toLowerCase().split(/\W+/).filter(w => w.length > 3);
        const freq  = {};
        words.forEach(w => { freq[w] = (freq[w] || 0) + 1; });
        const keywords = Object.entries(freq)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 20)
            .map(([w]) => w)
            .join(',');
        db.query('UPDATE tasks SET keywords=? WHERE id=?', [keywords, taskId],
            () => res.json({ success: true, keywords }));
        fs.unlinkSync(req.file.path);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/checkActivity', (req, res) => {
    const { taskId, text } = req.body;
    db.query('SELECT keywords FROM tasks WHERE id=?', [taskId], (err, r) => {
        if (!r || !r[0] || !r[0].keywords) return res.json({ status: 'no_keywords' });
        const match = r[0].keywords.split(',').some(w => text.toLowerCase().includes(w));
        res.json({ status: match ? 'productive' : 'distracted' });
    });
});

/* ════════════════════════════════════════════════
   START SERVER
════════════════════════════════════════════════ */

app.listen(3000, () => console.log('🔥 FocusForge running on http://localhost:3000'));
