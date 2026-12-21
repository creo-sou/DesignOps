CREATE TABLE members (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('lead','designer')), user_id TEXT UNIQUE, active INTEGER NOT NULL DEFAULT 1, skill TEXT NOT NULL DEFAULT '', capacity INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, joined_at TEXT, removed_at TEXT);
--> statement-breakpoint
CREATE UNIQUE INDEX only_one_lead ON members(role) WHERE role='lead';
--> statement-breakpoint
CREATE TABLE requests (id TEXT PRIMARY KEY, record TEXT NOT NULL CHECK(json_valid(record)), rev INTEGER NOT NULL DEFAULT 0, assignee TEXT REFERENCES members(id), status TEXT NOT NULL, created_at TEXT NOT NULL, submission_id TEXT NOT NULL UNIQUE);
--> statement-breakpoint
CREATE INDEX requests_assignee_status ON requests(assignee,status);
--> statement-breakpoint
CREATE INDEX requests_created ON requests(created_at);
--> statement-breakpoint
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE notifications (id TEXT PRIMARY KEY, request_id TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX notifications_created ON notifications(created_at);

