CREATE TABLE members (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('lead','designer')), user_id TEXT UNIQUE, active INTEGER NOT NULL DEFAULT 1, skill TEXT NOT NULL DEFAULT '', capacity INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, joined_at TEXT, removed_at TEXT);

CREATE UNIQUE INDEX only_one_lead ON members(role) WHERE role='lead';

CREATE TABLE requests (id TEXT PRIMARY KEY, record TEXT NOT NULL CHECK ((record::jsonb) IS NOT NULL), rev INTEGER NOT NULL DEFAULT 0, assignee TEXT REFERENCES members(id), status TEXT NOT NULL, created_at TEXT NOT NULL, submission_id TEXT NOT NULL UNIQUE);

CREATE INDEX requests_assignee_status ON requests(assignee,status);

CREATE INDEX requests_created ON requests(created_at);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE notifications (id TEXT PRIMARY KEY, request_id TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL);

CREATE INDEX notifications_created ON notifications(created_at);


CREATE TABLE designer_checkins (id TEXT PRIMARY KEY, request_id TEXT NOT NULL REFERENCES requests(id), member_id TEXT NOT NULL REFERENCES members(id), work_date TEXT NOT NULL, expected INTEGER NOT NULL DEFAULT 0, expected_at TEXT, response TEXT, note TEXT NOT NULL DEFAULT '', evidence TEXT NOT NULL DEFAULT '', responded_at TEXT, created_at TEXT NOT NULL, UNIQUE(request_id,member_id,work_date));

CREATE INDEX checkins_member_date ON designer_checkins(member_id,work_date);

CREATE INDEX checkins_work_date ON designer_checkins(work_date);

CREATE TABLE designer_alerts (id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), request_id TEXT REFERENCES requests(id), kind TEXT NOT NULL CHECK(kind IN ('assignment','daily')), work_date TEXT NOT NULL, dedupe_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, read_at TEXT, delivery_status TEXT NOT NULL DEFAULT 'in_app', slack_user_id TEXT, delivered_at TEXT, error_code TEXT);

CREATE INDEX designer_alerts_member ON designer_alerts(member_id,created_at);

CREATE TABLE daily_checkin_runs (work_date TEXT PRIMARY KEY, ran_at TEXT NOT NULL, eligible INTEGER NOT NULL, new_alerts INTEGER NOT NULL);

CREATE TABLE slack_interactions (key TEXT PRIMARY KEY, created_at TEXT NOT NULL);


CREATE TABLE IF NOT EXISTS lead_assistant_receipts (
  alert_key TEXT PRIMARY KEY,
  notified_at TEXT NOT NULL
);
