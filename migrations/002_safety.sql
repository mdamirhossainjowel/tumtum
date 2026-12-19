ALTER TABLE sessions ADD COLUMN device_hash text NOT NULL DEFAULT '';
CREATE INDEX sessions_device_idx ON sessions (device_hash);

CREATE TABLE appeals (
  id bigserial PRIMARY KEY,
  session_id uuid NOT NULL,
  device_hash text NOT NULL,
  ip_hash text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX appeals_one_open_idx ON appeals (device_hash) WHERE status = 'open';
