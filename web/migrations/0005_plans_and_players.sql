-- Entitlement derived from the Stripe subscription cached in KV.
ALTER TABLE teams ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'
    CHECK (plan IN ('free', 'pro', 'network'));

-- Counted at session creation so deleting sessions does not restore quota.
CREATE TABLE team_usage (
    team_id TEXT NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    period TEXT NOT NULL,
    scans INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (team_id, period)
);

CREATE TABLE players (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    minecraft_uuid TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'none'
        CHECK (status IN ('none', 'watched', 'banned', 'cleared')),
    first_seen_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    UNIQUE (team_id, minecraft_uuid)
);

CREATE INDEX players_team_seen ON players (team_id, last_seen_at);

ALTER TABLE sessions ADD COLUMN player_id TEXT REFERENCES players (id) ON DELETE SET NULL;
ALTER TABLE sessions ADD COLUMN device_hash TEXT;
ALTER TABLE sessions ADD COLUMN retained INTEGER NOT NULL DEFAULT 0;

CREATE INDEX sessions_device ON sessions (team_id, device_hash);
CREATE INDEX sessions_player ON sessions (player_id, created_at);

-- Accounts seen on a device; the basis of alt linking.
CREATE TABLE device_accounts (
    team_id TEXT NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    device_hash TEXT NOT NULL,
    minecraft_uuid TEXT NOT NULL,
    name TEXT NOT NULL,
    last_seen_at INTEGER NOT NULL,
    PRIMARY KEY (team_id, device_hash, minecraft_uuid)
);

CREATE INDEX device_accounts_uuid ON device_accounts (team_id, minecraft_uuid);
