ALTER TABLE sessions ADD COLUMN share_token TEXT;

CREATE UNIQUE INDEX sessions_share_token ON sessions (share_token);
