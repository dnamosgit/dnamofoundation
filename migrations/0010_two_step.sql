-- Phase 8: two-step sign-in with an authenticator app.
-- totp_secret is the shared secret once confirmed; totp_pending holds it while a person is still setting up.
-- totp_last is the last time step accepted (a code cannot be used twice); recovery holds hashes of one-time codes.
ALTER TABLE users ADD COLUMN totp_secret TEXT;
ALTER TABLE users ADD COLUMN totp_pending TEXT;
ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN totp_last INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN recovery TEXT;

-- After the password is right, the second step must follow within a few minutes.
CREATE TABLE mfa_pending (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
