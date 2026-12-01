CREATE TABLE users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    avatar TEXT
);

CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users (id),
    code TEXT NOT NULL UNIQUE,
    token_hash TEXT UNIQUE,
    player TEXT,
    status TEXT NOT NULL DEFAULT 'waiting'
        CHECK (status IN ('waiting', 'running', 'complete')),
    verdict TEXT,
    host TEXT,
    finding_counts TEXT,
    scanner_version TEXT,
    rules_version TEXT,
    created_at INTEGER NOT NULL,
    started_at INTEGER,
    finished_at INTEGER
);

CREATE INDEX sessions_owner ON sessions (owner_id, created_at);
CREATE INDEX sessions_created ON sessions (created_at);
