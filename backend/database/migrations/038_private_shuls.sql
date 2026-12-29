CREATE TABLE IF NOT EXISTS shul_join_requests (
    shul_id TEXT NOT NULL REFERENCES shuls(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (shul_id, user_id)
) STRICT;
CREATE INDEX IF NOT EXISTS shul_join_requests_user ON shul_join_requests(user_id);
