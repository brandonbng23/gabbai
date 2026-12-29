CREATE TABLE IF NOT EXISTS shul_memberships (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    shul_id TEXT NOT NULL REFERENCES shuls(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('member', 'admin', 'guest')),
    frozen INTEGER NOT NULL DEFAULT 0 CHECK (frozen IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, shul_id)
) STRICT;
CREATE INDEX IF NOT EXISTS shul_memberships_shul ON shul_memberships(shul_id, role);

INSERT OR IGNORE INTO shul_memberships (user_id, shul_id, role, frozen)
SELECT id, shul_id, role, frozen FROM users WHERE shul_id IS NOT NULL;

-- The users row retains the selected shul for existing account/session consumers.
-- Keep its selected membership in sync for profile creation and legacy writes.
CREATE TRIGGER IF NOT EXISTS users_insert_membership AFTER INSERT ON users
WHEN NEW.shul_id IS NOT NULL BEGIN
    INSERT INTO shul_memberships (user_id, shul_id, role, frozen)
    VALUES (NEW.id, NEW.shul_id, NEW.role, NEW.frozen);
END;
CREATE TRIGGER IF NOT EXISTS users_update_membership AFTER UPDATE OF shul_id, role, frozen ON users
WHEN NEW.shul_id IS NOT NULL BEGIN
    INSERT INTO shul_memberships (user_id, shul_id, role, frozen)
    VALUES (NEW.id, NEW.shul_id, NEW.role, NEW.frozen)
    ON CONFLICT(user_id, shul_id) DO UPDATE SET role = excluded.role, frozen = excluded.frozen;
END;
