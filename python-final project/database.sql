-- SchoolFlow relational database schema (SQLite 3)
-- This schema is a standalone design. The browser prototype uses localStorage;
-- this SQL file is NOT connected to the website unless a backend is implemented.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    user_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name     TEXT NOT NULL CHECK(length(trim(full_name)) > 0),
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'ar'
        CHECK(preferred_language IN ('ar', 'en')),
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subjects (
    subject_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL,
    name       TEXT NOT NULL,
    color      TEXT NOT NULL DEFAULT '#DCD6F7',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, name),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tasks (
    task_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL,
    subject_id   INTEGER,
    title        TEXT NOT NULL CHECK(length(trim(title)) > 0),
    description  TEXT,
    task_type    TEXT NOT NULL DEFAULT 'assignment',
    priority     TEXT NOT NULL DEFAULT 'medium'
        CHECK(priority IN ('low', 'medium', 'high')),
    due_date     TEXT NOT NULL, -- ISO date: YYYY-MM-DD
    is_completed INTEGER NOT NULL DEFAULT 0 CHECK(is_completed IN (0, 1)),
    created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(subject_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS study_schedules (
    schedule_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    subject_id  INTEGER,
    title       TEXT NOT NULL CHECK(length(trim(title)) > 0),
    study_date  TEXT NOT NULL,
    start_time  TEXT NOT NULL, -- HH:MM, 24-hour clock
    end_time    TEXT NOT NULL,
    created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK(end_time > start_time),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(subject_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_due
    ON tasks(user_id, due_date, is_completed);
CREATE INDEX IF NOT EXISTS idx_schedules_user_date
    ON study_schedules(user_id, study_date, start_time);

-- Demo records for local schema inspection. Use a reserved example email.
INSERT OR IGNORE INTO users(user_id, full_name, email, password_hash)
VALUES (1, 'Demo Student', 'demo@schoolflow.local', 'REPLACE_WITH_A_REAL_PASSWORD_HASH');

INSERT OR IGNORE INTO subjects(subject_id, user_id, name, color) VALUES
(1, 1, 'Mathematics', '#DCD6F7'),
(2, 1, 'Physics', '#C9E3F5'),
(3, 1, 'Biology', '#CDEBDD');

INSERT OR IGNORE INTO tasks(task_id, user_id, subject_id, title, description, task_type, priority, due_date)
VALUES
(1, 1, 1, 'Complete algebra worksheet', 'Practice equations', 'assignment', 'high', date('now', '+1 day')),
(2, 1, 2, 'Review motion laws', 'Review class notes', 'revision', 'medium', date('now', '+3 days'));

INSERT OR IGNORE INTO study_schedules(schedule_id, user_id, subject_id, title, study_date, start_time, end_time)
VALUES
(1, 1, 2, 'Motion laws review', date('now'), '16:00', '16:45'),
(2, 1, 1, 'Algebra practice', date('now', '+1 day'), '17:00', '18:00');

-- Example queries:
-- SELECT * FROM tasks WHERE user_id = 1 ORDER BY due_date;
-- SELECT * FROM study_schedules WHERE user_id = 1 ORDER BY study_date, start_time;
