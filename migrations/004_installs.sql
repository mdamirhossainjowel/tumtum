-- Anonymous counters (no identifiers). Currently only the number of app installs.
CREATE TABLE IF NOT EXISTS counters (
  name text PRIMARY KEY,
  value bigint NOT NULL DEFAULT 0
);
INSERT INTO counters (name, value) VALUES ('app_installs', 0) ON CONFLICT DO NOTHING;
