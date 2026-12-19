ALTER TABLE sessions ADD COLUMN policy_version text NOT NULL DEFAULT '';
ALTER TABLE sessions ADD COLUMN policy_accepted_at timestamptz;

-- Evidence lives in its own table: it exists only when a reporter chose messages and confirmed.
CREATE TABLE report_evidence (
  report_id bigint PRIMARY KEY REFERENCES reports ON DELETE CASCADE,
  content jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO report_evidence (report_id, content) SELECT id, evidence FROM reports WHERE evidence IS NOT NULL;
ALTER TABLE reports DROP COLUMN evidence;

CREATE TABLE privacy_requests (
  id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('access','deletion','other')),
  contact_email text,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE INDEX privacy_requests_status_idx ON privacy_requests (status, created_at DESC);

CREATE TABLE law_enforcement_requests (
  id bigserial PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now(),
  authority text NOT NULL,
  reference text,
  summary text NOT NULL,
  decision text NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending','disclosed','refused','escalated')),
  notes text,
  recorded_by text NOT NULL
);

CREATE TABLE security_incidents (
  id bigserial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  severity text NOT NULL CHECK (severity IN ('low','medium','high','critical')),
  title text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','contained','resolved')),
  recorded_by text NOT NULL
);
