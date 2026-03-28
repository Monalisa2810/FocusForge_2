CREATE DATABASE IF NOT EXISTS focusforge_db;
USE focusforge_db;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('user', 'admin') DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE tasks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(50) DEFAULT 'General',
    priority ENUM('low', 'medium', 'high') DEFAULT 'medium',
    status ENUM('pending', 'in_progress', 'completed') DEFAULT 'pending',
    start_time DATETIME,
    end_time DATETIME,
    duration INT DEFAULT 0 COMMENT 'seconds',
    keywords TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    task_id INT,
    started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    ended_at DATETIME,
    duration_seconds INT DEFAULT 0,
    notes VARCHAR(255),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
);

CREATE TABLE distractions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    type VARCHAR(100) NOT NULL,
    minutes INT NOT NULL,
    severity ENUM('low', 'medium', 'high') DEFAULT 'medium',
    date DATE DEFAULT (CURDATE()),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE goals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    target_value INT NOT NULL COMMENT 'e.g. 10 tasks or 120 minutes',
    goal_type ENUM('tasks', 'focus_time', 'distraction_limit') NOT NULL,
    period ENUM('daily', 'weekly') DEFAULT 'weekly',
    created_at DATE DEFAULT (CURDATE()),
    deadline DATE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE badges (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    badge_name VARCHAR(100) NOT NULL,
    description VARCHAR(255),
    earned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- --------------------------------------------------------
-- Stored Procedure: Productivity Score
-- Score = (completion % * 60) + (focus hours capped at 30) - (distraction penalty capped at 20)
-- Max possible score = 110
-- --------------------------------------------------------
DELIMITER $$
CREATE PROCEDURE get_productivity_score(IN uid INT, OUT score DECIMAL(5,2))
BEGIN
    DECLARE total_tasks  INT DEFAULT 0;
    DECLARE done_tasks   INT DEFAULT 0;
    DECLARE focus_secs   INT DEFAULT 0;
    DECLARE dist_mins    INT DEFAULT 0;

    SELECT COUNT(*),
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END),
           IFNULL(SUM(duration), 0)
    INTO total_tasks, done_tasks, focus_secs
    FROM tasks WHERE user_id = uid;

    SELECT IFNULL(SUM(minutes), 0)
    INTO dist_mins
    FROM distractions WHERE user_id = uid;

    IF total_tasks > 0 THEN
        SET score = ROUND(
            (done_tasks / total_tasks) * 60
            + LEAST(focus_secs / 3600.0, 30)
            - LEAST(dist_mins / 10.0, 20)
        , 2);
        IF score < 0 THEN SET score = 0; END IF;
    ELSE
        SET score = 0;
    END IF;
END$$
DELIMITER ;

-- --------------------------------------------------------
-- View: Daily Summary per user (used by admin analytics)
-- --------------------------------------------------------
CREATE VIEW daily_summary AS
SELECT
    u.id   AS user_id,
    u.name AS user_name,
    DATE(t.created_at) AS day,
    COUNT(t.id) AS total_tasks,
    SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks,
    IFNULL(SUM(t.duration), 0) AS focus_seconds,
    IFNULL((
        SELECT SUM(d.minutes) FROM distractions d
        WHERE d.user_id = u.id AND d.date = DATE(t.created_at)
    ), 0) AS distraction_minutes
FROM users u
LEFT JOIN tasks t ON t.user_id = u.id
GROUP BY u.id, u.name, DATE(t.created_at);

-- --------------------------------------------------------
-- Seed data
-- --------------------------------------------------------
INSERT INTO users (name, email, password, role) VALUES
('Admin', 'admin@focusforge.com', 'admin123', 'admin');
