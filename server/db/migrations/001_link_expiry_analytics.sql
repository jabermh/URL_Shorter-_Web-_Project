ALTER TABLE urls ADD COLUMN IF NOT EXISTS slug TEXT;
UPDATE urls SET slug = id WHERE slug IS NULL;
ALTER TABLE urls ALTER COLUMN slug SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_urls_slug ON urls(slug);

ALTER TABLE urls ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
UPDATE urls SET clicks = 0 WHERE clicks IS NULL;
ALTER TABLE urls ALTER COLUMN clicks SET DEFAULT 0;
ALTER TABLE urls ALTER COLUMN clicks SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_urls_expires_at ON urls(expires_at);

CREATE TABLE IF NOT EXISTS click_events (
  id BIGSERIAL PRIMARY KEY,
  url_id TEXT NOT NULL REFERENCES urls(id) ON DELETE CASCADE,
  clicked_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  country_code TEXT,
  region TEXT,
  city TEXT,
  device_type TEXT NOT NULL DEFAULT 'unknown',
  browser TEXT NOT NULL DEFAULT 'Unknown',
  operating_system TEXT NOT NULL DEFAULT 'Unknown',
  referrer TEXT
);

CREATE INDEX IF NOT EXISTS idx_click_events_url_clicked
  ON click_events(url_id, clicked_at DESC);
CREATE INDEX IF NOT EXISTS idx_click_events_country ON click_events(country_code);
CREATE INDEX IF NOT EXISTS idx_click_events_device ON click_events(device_type);
