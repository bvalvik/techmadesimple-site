-- D1 schema for the Follower Hub
-- Cloudflare D1 (SQLite). Free tier: 5M rows read/day, 100k rows written/day, 5 GB.

CREATE TABLE IF NOT EXISTS subscribers (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name     TEXT    NOT NULL,
  last_name      TEXT,
  email          TEXT    NOT NULL COLLATE NOCASE,
  consent        INTEGER NOT NULL DEFAULT 0,
  consent_at     TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT,
  source         TEXT,
  ip             TEXT,
  user_agent     TEXT,
  access_token   TEXT    NOT NULL UNIQUE,
  unsub_token    TEXT    NOT NULL UNIQUE,
  unsubscribed_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscribers_email  ON subscribers(email);
CREATE INDEX        IF NOT EXISTS idx_subscribers_access ON subscribers(access_token);
CREATE INDEX        IF NOT EXISTS idx_subscribers_unsub  ON subscribers(unsub_token);
CREATE INDEX        IF NOT EXISTS idx_subscribers_consent ON subscribers(consent, unsubscribed_at);

-- Supporting instructions shown on the dashboard, one row per video or article.
CREATE TABLE IF NOT EXISTS resources (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  description TEXT,
  url         TEXT NOT NULL,
  series      TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 100,
  published   INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_resources_list ON resources(published, sort_order);

-- Seed with the password manager video so the dashboard is not empty on day one.
INSERT INTO resources (title, description, url, series, sort_order)
SELECT 'Three Locks on Every Door · Part 1 - iPhone',
       'Where the Passwords app lives, and the one switch most people miss.',
       '/instructions/password-managers-iphone',
       'Three Locks on Every Door', 10
WHERE NOT EXISTS (SELECT 1 FROM resources WHERE title LIKE 'Password Managers on iPhone%');

INSERT INTO resources (title, description, url, series, sort_order)
SELECT 'Three Locks on Every Door · Part 1 - Android',
       'Google Password Manager, and how to turn autofill on.',
       '/instructions/password-managers-android',
       'Three Locks on Every Door', 20
WHERE NOT EXISTS (SELECT 1 FROM resources WHERE title LIKE 'Password Managers on Android%');

INSERT INTO resources (title, description, url, series, sort_order)
SELECT 'How to Scan a QR Code Safely',
       'Three steps to scan one, and the habit that stops you being scammed.',
       '/instructions/qr-codes',
       'QR Codes', 30
WHERE NOT EXISTS (SELECT 1 FROM resources WHERE url = '/instructions/qr-codes');
