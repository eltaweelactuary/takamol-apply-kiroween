CREATE TABLE IF NOT EXISTS users (
  uid               TEXT PRIMARY KEY,
  email             TEXT NOT NULL,
  email_verified    INTEGER NOT NULL DEFAULT 0,
  disposable        INTEGER NOT NULL DEFAULT 0,
  credits           INTEGER NOT NULL DEFAULT 0,
  credits_expire_at INTEGER,            -- epoch ms; NULL = no paid credits
  free_used         INTEGER NOT NULL DEFAULT 0,
  created_at        INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  id          TEXT PRIMARY KEY,
  uid         TEXT NOT NULL,
  source      TEXT NOT NULL,            -- 'paid' | 'trial'
  status      TEXT NOT NULL,            -- 'ok' | 'failed'
  model       TEXT,
  fit_score   INTEGER,
  job_title   TEXT,
  company     TEXT,
  result_json TEXT,                     -- deleted after 30 days
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS runs_uid ON runs(uid, created_at);

CREATE TABLE IF NOT EXISTS payments (
  id          TEXT PRIMARY KEY,
  uid         TEXT NOT NULL,
  package     TEXT NOT NULL,
  amount_egp  INTEGER NOT NULL,
  method      TEXT NOT NULL,            -- 'instapay'
  reference   TEXT NOT NULL,
  status      TEXT NOT NULL,            -- 'pending' | 'approved' | 'rejected'
  created_at  INTEGER NOT NULL,
  reviewed_at INTEGER
);
CREATE INDEX IF NOT EXISTS payments_status ON payments(status, created_at);

-- SHA-256 of emails that already used the free trial, kept after account
-- deletion so deleting and re-joining does not grant a second trial.
CREATE TABLE IF NOT EXISTS used_trials (
  email_hash TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS daily_counters (
  day        TEXT PRIMARY KEY,          -- YYYY-MM-DD UTC
  free_runs  INTEGER NOT NULL DEFAULT 0
);

-- Emails sent from the user's own Gmail, with open/click tracking. Deleted after 90 days.
CREATE TABLE IF NOT EXISTS sends (
  id            TEXT PRIMARY KEY,         -- random UUID, also the tracking token
  uid           TEXT NOT NULL,
  run_id        TEXT,
  to_email      TEXT NOT NULL,
  subject       TEXT,
  links_json    TEXT NOT NULL DEFAULT '[]', -- tracked target URLs, index = link number
  status        TEXT NOT NULL DEFAULT 'prepared', -- 'prepared' | 'sent' | 'failed'
  created_at    INTEGER NOT NULL,
  sent_at       INTEGER,
  open_count    INTEGER NOT NULL DEFAULT 0,
  first_open_at INTEGER,
  last_open_at  INTEGER,
  click_count   INTEGER NOT NULL DEFAULT 0,
  last_click_at INTEGER
);
CREATE INDEX IF NOT EXISTS sends_uid ON sends(uid, created_at);

CREATE TABLE IF NOT EXISTS send_clicks (
  send_id    TEXT NOT NULL,
  link_index INTEGER NOT NULL,
  at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS send_clicks_send ON send_clicks(send_id);
