-- Phase 7: first-party visitor activity (see server/track.js). No cookies and no
-- IP addresses are stored. A visitor is a hash that changes every day.
CREATE TABLE analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  site_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('view', 'click', 'leave')),
  pid TEXT,                -- one page load: joins a click or a leave to its view
  vid TEXT NOT NULL,       -- the visitor for one day (a hash; the salt is deleted daily)
  path TEXT NOT NULL,
  src TEXT,                -- where the visit came from: google, instagram, direct, internal, a campaign...
  ref TEXT,                -- the referring website
  campaign TEXT,
  device TEXT,             -- phone, tablet, desktop
  browser TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  label TEXT,              -- clicks: register, outbound, phone, email, download
  text TEXT,               -- clicks: what the link said
  target TEXT,             -- clicks: where it went
  dur INTEGER,             -- leave: seconds the page was in view
  scroll INTEGER           -- leave: how far down it was read, percent
);
CREATE INDEX analytics_site_at ON analytics_events (site_id, at);
CREATE INDEX analytics_site_type_at ON analytics_events (site_id, type, at);
CREATE INDEX analytics_vid_at ON analytics_events (vid, at);

CREATE TABLE analytics_salt (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);
