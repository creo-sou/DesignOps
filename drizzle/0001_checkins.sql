CREATE TABLE designer_checkins (id TEXT PRIMARY KEY, request_id TEXT NOT NULL REFERENCES requests(id), member_id TEXT NOT NULL REFERENCES members(id), work_date TEXT NOT NULL, expected INTEGER NOT NULL DEFAULT 0, expected_at TEXT, response TEXT, note TEXT NOT NULL DEFAULT '', evidence TEXT NOT NULL DEFAULT '', responded_at TEXT, created_at TEXT NOT NULL, UNIQUE(request_id,member_id,work_date));
--> statement-breakpoint
CREATE INDEX checkins_member_date ON designer_checkins(member_id,work_date);
--> statement-breakpoint
CREATE INDEX checkins_work_date ON designer_checkins(work_date);
--> statement-breakpoint
CREATE TABLE designer_alerts (id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), request_id TEXT REFERENCES requests(id), kind TEXT NOT NULL CHECK(kind IN ('assignment','daily')), work_date TEXT NOT NULL, dedupe_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, read_at TEXT, delivery_status TEXT NOT NULL DEFAULT 'in_app', slack_user_id TEXT, delivered_at TEXT, error_code TEXT);
--> statement-breakpoint
CREATE INDEX designer_alerts_member ON designer_alerts(member_id,created_at);
--> statement-breakpoint
CREATE TABLE daily_checkin_runs (work_date TEXT PRIMARY KEY, ran_at TEXT NOT NULL, eligible INTEGER NOT NULL, new_alerts INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE slack_interactions (key TEXT PRIMARY KEY, created_at TEXT NOT NULL);

