import crypto from "node:crypto";
import type http from "node:http";
import { promisify } from "node:util";
import type { Ctx } from "./app.ts";
import { HttpError, readJson, send, cookies, sha256 } from "./http.ts";
import { allow, ipHash, DEFAULT_SETTINGS } from "./safety.ts";
import { config } from "./config.ts";

const scrypt = promisify(crypto.scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
export async function hashPassword(password: string, salt = crypto.randomBytes(16)) {
  return `${salt.toString("hex")}:${(await scrypt(password, salt, 64)).toString("hex")}`;
}
async function verify(password: string, stored: string) {
  const hash = await hashPassword(password, Buffer.from(stored.split(":")[0], "hex"));
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(stored));
}
const RANK = { viewer: 1, moderator: 2, admin: 3 } as const;
type Role = keyof typeof RANK;

export function adminRoutes(ctx: Ctx) {
  const { db, redis } = ctx;
  return async (req: http.IncomingMessage, res: http.ServerResponse, url: URL, ip: string) => {
    const route = `${req.method} ${url.pathname.slice("/api/admin".length)}`;
    const flags = `HttpOnly; SameSite=Strict; Path=/api/admin${config.production ? "; Secure" : ""}`;

    if (route === "POST /login") {
      if (!(await allow(redis, `login:${ipHash(ip)}`, 10, 900))) throw new HttpError(429, "Too many attempts.");
      const { username, password } = await readJson(req);
      if (!(await allow(redis, `loginu:${String(username).toLowerCase().slice(0, 50)}`, 10, 900))) throw new HttpError(429, "Too many attempts.");
      const [u] = await db.query("SELECT username, password_hash, role FROM admin_users WHERE username = $1", [String(username)]);
      if (!u || !(await verify(String(password), u.password_hash))) throw new HttpError(401, "Wrong username or password.");
      const token = crypto.randomBytes(32).toString("base64url");
      await redis.cmd("SET", `admin:${sha256(token)}`, JSON.stringify({ username: u.username, role: u.role }), "EX", 3600 * 8);
      return send(res, 200, { username: u.username, role: u.role }, { "set-cookie": `sc_admin=${token}; Max-Age=28800; ${flags}` });
    }

    const token = cookies(req).sc_admin;
    const raw = token && (await redis.cmd<string | null>("GET", `admin:${sha256(token)}`));
    if (!raw) throw new HttpError(401, "Sign in required.");
    const who = JSON.parse(raw) as { username: string; role: Role };
    const need = (role: Role) => { if (RANK[who.role] < RANK[role]) throw new HttpError(403, "Your role can't do that."); };
    const audit = (action: string, target = "") =>
      db.query("INSERT INTO audit_log (admin_username, action, target) VALUES ($1,$2,$3)", [who.username, action, target]);

    if (route === "POST /logout") {
      await redis.cmd("DEL", `admin:${sha256(token!)}`);
      return send(res, 200, { ok: true }, { "set-cookie": `sc_admin=; Max-Age=0; ${flags}` });
    }
    if (route === "GET /overview") {
      const [counts] = await db.query(`SELECT
        (SELECT count(*) FROM sessions) AS "totalSessions",
        (SELECT count(*) FROM rooms WHERE ended_at IS NULL) AS "activeRooms",
        (SELECT count(*) FROM reports) AS "reports",
        (SELECT count(*) FROM reports WHERE status = 'open') AS "openReports",
        (SELECT count(*) FROM blocks) AS "blocks"`);
      return send(res, 200, {
        ...counts,
        activeUsers: await redis.cmd("ZCOUNT", "online", Date.now() - 35000, "+inf"),
        queue: await redis.cmd("ZCARD", "mm:queue"),
        messages: Number((await redis.cmd("GET", "stats:messages")) ?? 0),
        appInstalls: Number((await db.query("SELECT value FROM counters WHERE name = 'app_installs'"))[0]?.value ?? 0),
        uptimeSeconds: Math.round(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / 1e6),
        role: who.role,
      });
    }
    if (route === "GET /stats") return send(res, 200, {
      events: await db.query("SELECT kind, count(*)::int AS count FROM moderation_events WHERE created_at > now() - interval '7 days' GROUP BY kind ORDER BY count DESC"),
      reports: await db.query("SELECT reason, count(*)::int AS count FROM reports WHERE created_at > now() - interval '30 days' GROUP BY reason ORDER BY count DESC"),
      appeals: await db.query("SELECT status, count(*)::int AS count FROM appeals GROUP BY status"),
    });
    need("moderator");
    if (route === "GET /reports") {
      const rows = await db.query(`SELECT r.id, r.reported_id, r.reason, r.details, e.content AS evidence, r.status, r.created_at
        FROM reports r LEFT JOIN report_evidence e ON e.report_id = r.id
        ORDER BY (r.status='open') DESC, r.created_at DESC LIMIT 100`);
      const withEvidence = rows.filter((r: any) => r.evidence).length;
      if (withEvidence) await audit("evidence:view", String(withEvidence));
      return send(res, 200, rows);
    }
    if (route === "GET /privacy-requests") return send(res, 200, await db.query(
      "SELECT id, kind, contact_email, message, status, created_at FROM privacy_requests ORDER BY (status='open') DESC, created_at DESC LIMIT 100"));
    if (route === "POST /privacy-requests") {
      const { id, action } = await readJson(req);
      if (!["done", "rejected"].includes(action)) throw new HttpError(400, "Unknown action");
      const [r] = await db.query("UPDATE privacy_requests SET status = $2, closed_at = now(), contact_email = NULL WHERE id = $1 AND status = 'open' RETURNING id", [Number(id), action]);
      if (!r) throw new HttpError(404, "No such request");
      await audit(`privacy:${action}`, String(id));
      return send(res, 200, { ok: true });
    }
    if (route === "GET /events") return send(res, 200, await db.query(
      `SELECT session_id, kind, count(*) AS count, max(created_at) AS last FROM moderation_events
       GROUP BY session_id, kind ORDER BY max(created_at) DESC LIMIT 100`));
    if (route === "POST /reports") {
      const { id, action } = await readJson(req);
      if (!["suspend", "dismiss"].includes(action)) throw new HttpError(400, "Unknown action");
      const [r] = await db.query("UPDATE reports SET status = $2 WHERE id = $1 RETURNING reported_id, reported_ip_hash",
        [Number(id), action === "suspend" ? "actioned" : "dismissed"]);
      if (!r) throw new HttpError(404, "No such report");
      if (action === "suspend") {
        await ctx.suspend(r.reported_id);
        if (r.reported_ip_hash) await redis.cmd("SET", `banip:${r.reported_ip_hash}`, 1, "EX", 86400);
      }
      await audit(`report:${action}`, String(id));
      return send(res, 200, { ok: true });
    }
    if (route === "GET /appeals") return send(res, 200, await db.query(
      "SELECT id, session_id, message, status, created_at FROM appeals ORDER BY (status='open') DESC, created_at DESC LIMIT 100"));
    if (route === "POST /appeals") {
      const { id, action } = await readJson(req);
      if (!["accept", "reject"].includes(action)) throw new HttpError(400, "Unknown action");
      const [a] = await db.query("UPDATE appeals SET status = $2 WHERE id = $1 AND status = 'open' RETURNING session_id, device_hash, ip_hash",
        [Number(id), action === "accept" ? "accepted" : "rejected"]);
      if (!a) throw new HttpError(404, "No such appeal");
      if (action === "accept") {
        await redis.cmd("DEL", `bandev:${a.device_hash}`, `banip:${a.ip_hash}`, `strikes:${a.session_id}`);
        await db.query("UPDATE sessions SET suspended_at = NULL WHERE id = $1", [a.session_id]);
      }
      await audit(`appeal:${action}`, String(id));
      return send(res, 200, { ok: true });
    }
    if (route === "POST /suspend") {
      const { sessionId } = await readJson(req);
      if (!/^[0-9a-f-]{36}$/.test(String(sessionId))) throw new HttpError(400, "Bad session id");
      await ctx.suspend(sessionId);
      await audit("suspend", sessionId);
      return send(res, 200, { ok: true });
    }
    need("admin");
    if (route === "GET /law-enforcement") return send(res, 200, await db.query("SELECT * FROM law_enforcement_requests ORDER BY id DESC LIMIT 100"));
    if (route === "POST /law-enforcement") {
      const b = await readJson(req);
      const text = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
      if (!text(b.authority, 200) || !text(b.summary, 2000)) throw new HttpError(400, "Authority and summary are required.");
      const decision = ["pending", "disclosed", "refused", "escalated"].includes(b.decision) ? b.decision : "pending";
      await db.query("INSERT INTO law_enforcement_requests (authority, reference, summary, decision, notes, recorded_by) VALUES ($1,$2,$3,$4,$5,$6)",
        [text(b.authority, 200), text(b.reference, 200) || null, text(b.summary, 2000), decision, text(b.notes, 2000) || null, who.username]);
      await audit("law-enforcement:record", text(b.reference, 200));
      return send(res, 200, { ok: true });
    }
    if (route === "POST /law-enforcement/update") {
      const { id, decision, notes } = await readJson(req);
      if (!["pending", "disclosed", "refused", "escalated"].includes(decision)) throw new HttpError(400, "Unknown decision");
      await db.query("UPDATE law_enforcement_requests SET decision = $2, notes = $3 WHERE id = $1", [Number(id), decision, String(notes ?? "").slice(0, 2000) || null]);
      await audit("law-enforcement:update", String(id));
      return send(res, 200, { ok: true });
    }
    if (route === "GET /incidents") return send(res, 200, await db.query("SELECT * FROM security_incidents ORDER BY id DESC LIMIT 100"));
    if (route === "POST /incidents") {
      const b = await readJson(req);
      if (!["low", "medium", "high", "critical"].includes(b.severity) || !String(b.title ?? "").trim()) throw new HttpError(400, "Severity and title are required.");
      await db.query("INSERT INTO security_incidents (severity, title, details, recorded_by) VALUES ($1,$2,$3,$4)",
        [b.severity, String(b.title).trim().slice(0, 200), String(b.details ?? "").slice(0, 4000) || null, who.username]);
      await audit("incident:record", String(b.title).slice(0, 80));
      return send(res, 200, { ok: true });
    }
    if (route === "POST /incidents/update") {
      const { id, status } = await readJson(req);
      if (!["open", "contained", "resolved"].includes(status)) throw new HttpError(400, "Unknown status");
      await db.query("UPDATE security_incidents SET status = $2 WHERE id = $1", [Number(id), status]);
      await audit("incident:update", `${id}:${status}`);
      return send(res, 200, { ok: true });
    }
    if (route === "GET /settings") return send(res, 200, ctx.settings());
    if (route === "PUT /settings") {
      const body = await readJson(req);
      for (const [key, value] of Object.entries(body)) {
        const def = (DEFAULT_SETTINGS as Record<string, unknown>)[key];
        const valid = typeof def === "number" ? Number.isInteger(value) && (value as number) > 0
          : Array.isArray(def) && Array.isArray(value) && value.every((v) => typeof v === "string" && v.length <= 300) && value.length <= 500;
        if (!valid) throw new HttpError(400, `Invalid value for ${key}`);
      }
      for (const [key, value] of Object.entries(body))
        await db.query("INSERT INTO system_settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = $2", [key, JSON.stringify(value)]);
      await ctx.reload();
      await audit("settings", Object.keys(body).join(","));
      return send(res, 200, ctx.settings());
    }
    if (route === "GET /audit") return send(res, 200, await db.query("SELECT * FROM audit_log ORDER BY id DESC LIMIT 100"));
    throw new HttpError(404, "Not found");
  };
}
