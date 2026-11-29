-- Phase 6: four roles (owner, admin, user, social), an append-only audit log,
-- pop-up drafts that an admin approves, and a database-level guard for the owner.

-- 1. Widen the allowed roles. SQLite cannot change a CHECK in place, so the users
--    table is rebuilt. Sessions and invitations point at it, so they are rebuilt too
--    (the rows are kept; nobody is signed out).
CREATE TABLE _sessions_bak AS SELECT * FROM sessions;
CREATE TABLE _invites_bak AS SELECT * FROM invites;

CREATE TABLE users_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'user', 'social')),
  pass_hash TEXT NOT NULL,
  pass_salt TEXT NOT NULL,
  pass_iter INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
INSERT INTO users_new (id, email, name, role, pass_hash, pass_salt, pass_iter, created_at)
  SELECT id, email, name, role, pass_hash, pass_salt, pass_iter, created_at FROM users;

DROP TABLE sessions;
DROP TABLE invites;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
INSERT INTO sessions SELECT token_hash, user_id, created_at, expires_at FROM _sessions_bak;

-- An invitation now carries the role the new person will get.
CREATE TABLE invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('invite', 'reset')),
  email TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  created_by INTEGER,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'user', 'social'))
);
INSERT INTO invites (id, token_hash, kind, email, user_id, created_by, created_at, expires_at)
  SELECT id, token_hash, kind, email, user_id, created_by, created_at, expires_at FROM _invites_bak;

DROP TABLE _sessions_bak;
DROP TABLE _invites_bak;

-- 2. The owner can never be removed or demoted, whatever the application does.
CREATE TRIGGER users_keep_owner_delete BEFORE DELETE ON users
WHEN OLD.role = 'owner'
BEGIN SELECT RAISE(ABORT, 'The owner account cannot be removed.'); END;

CREATE TRIGGER users_keep_owner_role BEFORE UPDATE OF role ON users
WHEN OLD.role = 'owner' AND NEW.role <> 'owner'
BEGIN SELECT RAISE(ABORT, 'The owner account cannot be changed.'); END;

CREATE TRIGGER users_one_owner_insert BEFORE INSERT ON users
WHEN NEW.role = 'owner' AND EXISTS (SELECT 1 FROM users WHERE role = 'owner')
BEGIN SELECT RAISE(ABORT, 'There can be only one owner.'); END;

CREATE TRIGGER users_one_owner_update BEFORE UPDATE OF role ON users
WHEN NEW.role = 'owner' AND OLD.role <> 'owner'
BEGIN SELECT RAISE(ABORT, 'There can be only one owner.'); END;

-- 3. The audit log. Each row carries a hash of the row before it, so a gap or an
--    edit shows up when the chain is checked. Rows cannot be changed or deleted.
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  actor_id INTEGER,
  actor_name TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  site_id INTEGER,
  category TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  detail TEXT,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL
);
CREATE INDEX audit_at ON audit_log (at DESC);
CREATE INDEX audit_actor ON audit_log (actor_id, at DESC);

CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'The audit log cannot be changed.'); END;

CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log
BEGIN SELECT RAISE(ABORT, 'The audit log cannot be changed.'); END;

-- 4. Pop-up drafts. When a User or Social media account saves a pop-up, the proposed
--    version waits in draft until an owner or admin approves it. approved = 0 marks
--    a pop-up that has never been approved (it is never shown).
ALTER TABLE popups ADD COLUMN draft TEXT;
ALTER TABLE popups ADD COLUMN draft_by INTEGER;
ALTER TABLE popups ADD COLUMN draft_at INTEGER;
ALTER TABLE popups ADD COLUMN approved INTEGER NOT NULL DEFAULT 1;
