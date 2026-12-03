-- Dedication requests sent by visitors from the "Dedicate this day" form on the site.
-- Only visible in the admin panel. The requester's contact details are never published.
CREATE TABLE IF NOT EXISTS dedication_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('memory', 'honor')),
  name TEXT NOT NULL,          -- the person the day is dedicated to, as the requester wrote it
  by_line TEXT,                -- optional "dedicated by" line
  requester_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  message TEXT,
  lang TEXT,                   -- language the visitor used on the site
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'done', 'declined')),
  ip_hash TEXT,                -- one-way hash of the sender's address, only to limit repeated sending
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS dedication_requests_created ON dedication_requests (created_at);
CREATE INDEX IF NOT EXISTS dedication_requests_ip ON dedication_requests (ip_hash, created_at);
