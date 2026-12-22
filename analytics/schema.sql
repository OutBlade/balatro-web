CREATE TABLE IF NOT EXISTS sessions (
  sid     TEXT PRIMARY KEY,
  at      INTEGER NOT NULL,   -- first batch, unix seconds
  device  TEXT NOT NULL,
  version TEXT NOT NULL,
  load_ms INTEGER             -- NULL: the game never started
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS sessions_at ON sessions(at);

CREATE TABLE IF NOT EXISTS events (
  sid    TEXT NOT NULL,
  seq    INTEGER NOT NULL,
  kind   TEXT NOT NULL,       -- screen | click
  screen TEXT NOT NULL,
  target TEXT NOT NULL,
  ms     INTEGER,
  ante   INTEGER,
  x      INTEGER,
  y      INTEGER,
  keys   TEXT,                -- JSON: button -> presses
  PRIMARY KEY (sid, seq)
) WITHOUT ROWID;
