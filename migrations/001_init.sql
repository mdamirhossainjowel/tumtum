CREATE TABLE sessions (
  id uuid PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  nickname text NOT NULL,
  avatar_seed text NOT NULL,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  suspended_at timestamptz
);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

CREATE TABLE rooms (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  end_reason text
);
CREATE INDEX rooms_active_idx ON rooms (created_at) WHERE ended_at IS NULL;

CREATE TABLE participants (
  room_id uuid NOT NULL REFERENCES rooms ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  PRIMARY KEY (room_id, session_id)
);
CREATE INDEX participants_session_idx ON participants (session_id);

CREATE TABLE blocks (
  blocker_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

-- Reports keep session ids without foreign keys so they outlive expired sessions.
CREATE TABLE reports (
  id bigserial PRIMARY KEY,
  room_id uuid NOT NULL,
  reporter_id uuid NOT NULL,
  reported_id uuid NOT NULL,
  reported_ip_hash text,
  reason text NOT NULL,
  details text,
  evidence jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','actioned','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reports_status_idx ON reports (status, created_at DESC);

CREATE TABLE moderation_events (
  id bigserial PRIMARY KEY,
  session_id uuid NOT NULL,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX moderation_events_created_idx ON moderation_events (created_at DESC);

CREATE TABLE admin_users (
  id serial PRIMARY KEY,
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('viewer','moderator','admin'))
);

CREATE TABLE audit_log (
  id bigserial PRIMARY KEY,
  admin_username text NOT NULL,
  action text NOT NULL,
  target text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);
