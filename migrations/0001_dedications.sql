-- Dedications shown on the day view ("plaque"), edited in the admin panel.
-- Dates are secular dates (YYYY-MM-DD); a dedication covers start_date through end_date inclusive.
CREATE TABLE IF NOT EXISTS dedications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('memory', 'honor')),
  name TEXT NOT NULL,          -- shown to everyone, in Hebrew, exactly as given (e.g. with ז״ל)
  name_latin TEXT,             -- optional, shown under the Hebrew name in English, French and Spanish
  by_line TEXT,                -- optional, e.g. "נתרם ע״י משפחת כהן", shown as written
  private_note TEXT,           -- admin only, never published (contact, payment, etc.)
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS dedications_dates ON dedications (start_date, end_date);

-- Small key/value settings, e.g. the "Dedicate this day" invitation.
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
