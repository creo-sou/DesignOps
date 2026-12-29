CREATE TABLE brief_invite_lock (id INTEGER PRIMARY KEY CHECK(id=1));
INSERT INTO brief_invite_lock(id) VALUES(1);
CREATE TABLE brief_invite_attempts (
 id TEXT PRIMARY KEY,
 email_key TEXT NOT NULL,
 attempted_at TEXT NOT NULL
);
CREATE INDEX brief_invite_attempts_email_time ON brief_invite_attempts(email_key, attempted_at);
CREATE INDEX brief_invite_attempts_time ON brief_invite_attempts(attempted_at);
