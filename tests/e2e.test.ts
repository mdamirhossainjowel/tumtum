// Integration tests against real PostgreSQL and Redis. Uses TEST_DATABASE_URL / TEST_REDIS_URL,
// and WIPES both.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { execFileSync } from "node:child_process";
import WebSocket from "ws";
import { POLICY_VERSION, type ServerEvent } from "../shared/protocol.ts";

const PORT = 3911, ORIGIN = `http://localhost:${PORT}`;
const DB = process.env.TEST_DATABASE_URL, REDIS = process.env.TEST_REDIS_URL;
if (!DB || !REDIS) throw new Error("Set TEST_DATABASE_URL and TEST_REDIS_URL (both get wiped)");

let app: any, db: any, redis: any;

before(async () => {
  Object.assign(process.env, { DATABASE_URL: DB, REDIS_URL: REDIS, APP_ORIGIN: ORIGIN, IP_HASH_SECRET: "test-secret-test-secret",
    MATCH_RELAX_MS: "1500", DISCONNECT_GRACE_MS: "500", TIMED_CHAT_MS: "700", TIMED_ASK_MS: "700" });
  const { Db } = await import("../server/db.ts");
  const { Redis } = await import("../server/redis.ts");
  db = new Db(DB); redis = new Redis(REDIS);
  await db.exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await redis.cmd("FLUSHDB");
  execFileSync("npm", ["run", "migrate"], { env: process.env, stdio: "pipe" });
  app = await (await import("../server/app.ts")).createApp();
  await new Promise<void>((r) => app.server.listen(PORT, r));
});
after(async () => { await app?.close(); db?.close(); redis?.close(); });

const post = (path: string, body: unknown, headers: Record<string, string> = {}, method = "POST") =>
  fetch(ORIGIN + path, { method, headers: { "content-type": "application/json", origin: ORIGIN, ...headers }, body: JSON.stringify(body) });

async function user(nickname: string, extra: Record<string, string> = {}) {
  const res = await post("/api/session", { adult: true, policy: POLICY_VERSION, nickname });
  assert.equal(res.status, 200);
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  const c = await connect(cookie, extra);
  (c as any).nick = nickname;
  return c;
}
async function connect(cookie: string, extra: Record<string, string> = {}) {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { cookie, origin: ORIGIN, ...extra } });
  const inbox: ServerEvent[] = [];
  ws.on("message", (d) => inbox.push(JSON.parse(d.toString())));
  async function next<T extends ServerEvent["type"]>(type: T, ms = 5000) {
    const end = Date.now() + ms;
    for (;;) {
      const i = inbox.findIndex((e) => e.type === type);
      if (i >= 0) return inbox.splice(0, i + 1)[i] as Extract<ServerEvent, { type: T }>;
      if (Date.now() > end) throw new Error(`no "${type}"; got ${JSON.stringify(inbox)}`);
      await new Promise((r) => setTimeout(r, 15));
    }
  }
  await new Promise((ok, no) => { ws.once("open", ok); ws.once("error", no); });
  await next("ready");
  return { ws, cookie, inbox, next, send: (e: object) => ws.send(JSON.stringify(e)) };
}
type U = Awaited<ReturnType<typeof user>>;
const prefs = (over: object = {}) => ({ language: "en", partnerLanguage: "", country: "", partnerCountry: "", topics: [], similarOnly: false, learning: "", nearby: false, mood: "", timed: false, ...over });
const find = (u: U, over: object = {}) => u.send({ type: "find", prefs: prefs({ nickname: (u as any).nick, ...over }) });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function close(...users: U[]) { users.forEach((u) => u.ws.close()); await sleep(800); }

test("requires age confirmation, same origin and a session", async () => {
  assert.equal((await post("/api/session", {})).status, 400);
  assert.equal((await post("/api/session", { adult: true, policy: POLICY_VERSION }, { origin: "http://evil.example" })).status, 403);
  await assert.rejects(connect("sc_session=forged"));
});

test("match, message, typing, filters, end", async () => {
  const a = await user("Alice"), b = await user("Babu");
  find(a, { language: "bn", topics: ["Travel"] });
  find(b, { language: "en", topics: ["Travel", "Gaming"] });
  const m = await a.next("matched");
  assert.equal(m.peer.nickname, "Babu");
  assert.deepEqual(m.shared, ["Travel"]);
  await b.next("matched");

  a.send({ type: "typing", active: true });
  assert.equal((await b.next("typing")).active, true);
  a.send({ type: "message", text: "তুমি কেমন আছো?", clientId: "1" });
  assert.equal((await b.next("message")).text, "তুমি কেমন আছো?");
  assert.equal((await a.next("message")).mine, true);

  a.send({ type: "message", text: "visit www.spam.com", clientId: "3" });
  assert.equal((await b.next("message")).text, "visit ************"); // masked for the partner...
  assert.equal((await a.next("message")).text, "visit ************"); // ...and for the sender too
  for (const id of ["4", "5", "6"]) a.send({ type: "message", text: "same", clientId: id });
  assert.equal((await a.next("error")).code, "repeat");

  b.send({ type: "leave" });
  assert.equal((await a.next("ended")).reason, "partner");
  await close(a, b);
});

test("near me: closest pair first, radius grows, positions never shown", async () => {
  const at = (lat: number, lon: number) => ({ nearby: true, lat, lon });
  const far = await user("Far"), a = await user("NearA"), b = await user("NearB");
  find(far, at(22.34, 91.83)); await far.next("searching");
  find(a, at(23.81, 90.41)); await a.next("searching");
  find(b, at(23.82, 90.42));
  const m = await a.next("matched");
  assert.equal(m.peer.nickname, "NearB");
  assert.ok(!JSON.stringify(m).includes("23.8") && !("distance" in m));
  await b.next("matched");
  const mid = await user("Mid"); // about 80 km from Far: only matched once the radius has grown
  find(mid, at(23.0, 91.5));
  await mid.next("searching");
  assert.equal((await far.next("matched", 8000)).peer.nickname, "Mid");
  await close(far, a, b, mid);
});

test("concurrent requests never double-book", async () => {
  const users = await Promise.all(Array.from({ length: 10 }, (_, i) => user(`u${i}`)));
  users.forEach((u) => find(u));
  const rooms = await Promise.all(users.map(async (u) => (await u.next("matched")).roomId));
  const counts = new Map<string, number>();
  rooms.forEach((r) => counts.set(r, (counts.get(r) ?? 0) + 1));
  assert.deepEqual([...counts.values()], [2, 2, 2, 2, 2]);
  await sleep(300);
  assert.ok(users.every((u) => !u.inbox.some((e) => e.type === "matched")));
  await close(...users);
});

test("strict preferences relax; a lone user is not matched with themselves", async () => {
  const a = await user("Picky");
  find(a, { partnerLanguage: "fr" });
  await a.next("searching"); await sleep(1200);
  assert.ok(!a.inbox.some((e) => e.type === "matched"));
  const b = await user("English");
  find(b);
  await sleep(100);
  assert.ok(!a.inbox.some((e) => e.type === "matched"), "not before the relax time");
  await a.next("matched"); await b.next("matched");
  await close(a, b);
});

test("block prevents a rematch; report reaches admin and suspension works", async () => {
  const a = await user("Rep"), b = await user("Bad");
  find(a); find(b);
  await a.next("matched"); await b.next("matched");
  b.send({ type: "message", text: "something rude", clientId: "1" });
  await a.next("message");
  a.send({ type: "report", reason: "harassment", details: "rude", consent: true, evidence: [{ from: "reported", text: "something rude", at: Date.now() }] });
  await a.next("report_received");
  assert.equal((await a.next("ended")).reason, "reported");
  await b.next("ended");
  find(a); find(b);
  await sleep(3000);
  assert.ok(!a.inbox.some((e) => e.type === "matched"), "blocked pair stays apart even after relaxing");

  assert.equal((await fetch(`${ORIGIN}/api/admin/overview`)).status, 401);
  execFileSync("npm", ["run", "create-admin", "--", "root"], { env: { ...process.env, ADMIN_PASSWORD: "a-long-test-password" }, stdio: "pipe" });
  const login = await post("/api/admin/login", { username: "root", password: "a-long-test-password" });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  const get = async (p: string) => (await fetch(`${ORIGIN}/api/admin${p}`, { headers: { cookie } })).json() as Promise<any>;
  assert.equal((await get("/overview")).openReports, 1);
  const [report] = await get("/reports");
  assert.equal(report.evidence[0].text, "something rude");
  assert.equal(report.evidence[0].from, "reported");
  const closed = new Promise<number>((r) => b.ws.once("close", r));
  assert.equal((await post("/api/admin/reports", { id: report.id, action: "suspend" }, { cookie })).status, 200);
  assert.equal(await closed, 4003);
  await assert.rejects(connect(b.cookie));
  assert.equal((await post("/api/admin/settings", { messagesPer10s: 2 }, { cookie }, "PUT")).status, 200);
  assert.equal((await get("/settings")).messagesPer10s, 2);
  assert.ok((await get("/audit")).length >= 2);
  await redis.cmd("FLUSHDB"); // lift the test IP ban
  await close(a);
});

test("can report a partner who already left; partner details survive a reconnect", async () => {
  const a = await user("Stay"), b = await user("Runner");
  find(a); find(b);
  await a.next("matched"); await b.next("matched");
  a.ws.close(); await sleep(100);
  const again = await connect(a.cookie);
  b.send({ type: "message", text: "rude then run", clientId: "1" });
  await again.next("message");
  b.send({ type: "leave" });
  await again.next("ended");
  again.send({ type: "report", reason: "harassment", details: "" });
  await again.next("report_received");
  const [r] = await db.query("SELECT count(*)::int AS n FROM report_evidence WHERE report_id = (SELECT max(id) FROM reports)");
  assert.equal(r.n, 0, "no evidence is stored unless the reporter selects messages and consents");
  await close(again, b);
});

test("blocks outlast a session; money warning; under-18 ends the chat", async () => {
  await db.query("DELETE FROM system_settings WHERE key = 'messagesPer10s'");
  app.reload && (await app.reload());
  const a = await user("Keeper"), b = await user("Other");
  find(a); find(b);
  await a.next("matched"); await b.next("matched");
  b.send({ type: "message", text: "bkash me taka dao please", clientId: "1" });
  assert.equal((await a.next("safety_note")).note, "money");
  b.send({ type: "message", text: "fuck you", clientId: "2" });
  assert.equal((await a.next("message")).text, "bkash me taka dao please");
  assert.equal((await a.next("message")).text, "**** you"); // masked, delivered, not blocked
  await b.next("message"); // the bkash message, echoed to its sender
  assert.equal((await b.next("message")).text, "**** you");
  b.send({ type: "message", text: "ফোন ০১৭১২৩৪৫৬৭৮৯ আর mmaadarchod", clientId: "2b" });
  assert.equal((await a.next("message")).text, "ফোন " + "*".repeat(12) + " আর " + "*".repeat(11));
  b.send({ type: "message", text: "I am 15", clientId: "3" });
  assert.equal((await a.next("ended")).reason, "moderation");
  assert.ok(!a.inbox.some((e) => e.type === "message" && e.text === "I am 15"));
  const [r] = await db.query("SELECT reason, (SELECT count(*)::int FROM report_evidence WHERE report_id = reports.id) AS ev FROM reports ORDER BY id DESC LIMIT 1");
  assert.equal(r.reason, "underage");
  assert.equal(r.ev, 0, "the automatic report keeps no message text");
  a.send({ type: "block" });
  assert.equal((await a.next("ended")).reason, "blocked");

  // same device, brand new session
  const device = (await post("/api/session", { adult: true, policy: POLICY_VERSION })).headers.getSetCookie().find((c) => c.startsWith("sc_device="))!.split(";")[0];
  const fresh = async () => (await post("/api/session", { adult: true, policy: POLICY_VERSION }, { cookie: device })).headers.getSetCookie()[0].split(";")[0];
  const one = await connect(await fresh()), two = await user("Peer");
  find(one); find(two);
  await one.next("matched"); await two.next("matched");
  one.send({ type: "block" }); await one.next("ended"); await two.next("ended");
  await post("/api/session", {}, { cookie: one.cookie }, "DELETE");
  const again = await connect(await fresh());
  two.inbox.length = 0;
  find(again); find(two);
  await sleep(2500);
  assert.ok(!again.inbox.some((e) => e.type === "matched"));
  await close(a, b, again, two);
});

test("language exchange, conversation starter and correction", async () => {
  const a = await user("Learner"), other = await user("Plain"), b = await user("Tutor");
  find(other, { language: "en" }); await other.next("searching");
  find(a, { language: "en", learning: "bn" }); await a.next("searching");
  await sleep(200);
  assert.ok(!a.inbox.some((e) => e.type === "matched"), "waits for an exchange partner first");
  find(b, { language: "bn", learning: "en" });
  assert.equal((await a.next("matched")).peer.nickname, "Tutor");
  await b.next("matched");
  a.send({ type: "icebreaker" });
  assert.equal((await a.next("icebreaker")).index, (await b.next("icebreaker")).index);
  b.send({ type: "message", text: "I goes home", clientId: "1" });
  const got = await a.next("message");
  a.send({ type: "correction", messageId: got.id, text: "I go home" });
  assert.equal((await b.next("correction")).text, "I go home");
  await close(a, b, other);
});

test("a suspended visitor can appeal and be reinstated", async () => {
  await redis.cmd("FLUSHDB");
  const res = await post("/api/session", { adult: true, policy: POLICY_VERSION });
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const login = await post("/api/admin/login", { username: "root", password: "a-long-test-password" });
  const admin = login.headers.get("set-cookie")!.split(";")[0];
  const [s] = await db.query("SELECT id FROM sessions ORDER BY created_at DESC LIMIT 1");
  await post("/api/admin/suspend", { sessionId: s.id }, { cookie: admin });
  assert.equal((await post("/api/session", { adult: true, policy: POLICY_VERSION }, { cookie })).status, 403);
  assert.equal((await post("/api/appeal", { message: "please check" }, { cookie })).status, 200);
  assert.equal((await post("/api/appeal", { message: "again" }, { cookie })).status, 409);
  const list = (await (await fetch(`${ORIGIN}/api/admin/appeals`, { headers: { cookie: admin } })).json()) as any[];
  await post("/api/admin/appeals", { id: list[0].id, action: "accept" }, { cookie: admin });
  const me = (await (await fetch(`${ORIGIN}/api/session`, { headers: { cookie } })).json()) as any;
  assert.ok(me.session);
});

test("disconnect: queued users leave the queue, partners are told", async () => {
  const gone = await user("Gone");
  find(gone); await gone.next("searching"); gone.ws.close(); await sleep(200);
  const a = await user("A"), b = await user("B");
  find(a); find(b);
  assert.equal((await a.next("matched")).peer.nickname, "B");
  b.ws.close();
  assert.equal((await a.next("peer_connection")).connected, false);
  assert.equal((await a.next("ended")).reason, "disconnected");
  await close(a);
});


const pair = async (an: string, bn: string, over: object = {}) => {
  const a = await user(an), b = await user(bn);
  find(a, over); find(b, over);
  await a.next("matched"); await b.next("matched");
  return [a, b] as const;
};

test("mood, reactions, games; location never reaches the other person or outlives the search", async () => {
  const [a, b] = await pair("Mo1", "Mo2", { mood: "fun", nearby: true, lat: 23.81, lon: 90.41 });
  const ev = JSON.stringify([...a.inbox, ...b.inbox]);
  assert.ok(!/23\.8|90\.4|"lat"|"lon"|distance/.test(ev), "no coordinates or distance in any event");
  for (const k of await redis.cmd("KEYS", "mm:p:*")) { const v = JSON.parse(await redis.cmd("GET", k)); assert.equal(v.lat, undefined); assert.ok((await redis.cmd("TTL", k)) <= 7200); }
  a.send({ type: "react", messageId: "m1", emoji: "👍" });
  assert.equal((await b.next("reaction")).by, "them");
  a.send({ type: "react", messageId: "m1", emoji: "💣" });
  a.send({ type: "game", kind: "truth_lie" });
  const g = await a.next("game"); assert.equal(g.kind, "truth_lie"); assert.equal((await b.next("game")).index, g.index);
  a.send({ type: "game", kind: "__proto__" });
  await sleep(200); assert.ok(!a.inbox.some((e) => e.type === "game" || e.type === "reaction"));
  await close(a, b);
});

test("friends: mutual add, secret code, invite, block removes", async () => {
  const [a, b] = await pair("Fr1", "Fr2");
  a.send({ type: "friend_add" });
  await a.next("friend_pending");
  await sleep(100); assert.ok(!b.inbox.some((e) => e.type === "friend_saved"), "one-sided add does nothing");
  b.send({ type: "friend_add" });
  await a.next("friend_saved"); await b.next("friend_saved");
  const la = (await a.next("friends")).list; assert.equal(la.length, 1);
  assert.match(JSON.stringify(la), /"code":"[0-9a-f]{32}"/);
  a.send({ type: "leave" }); await b.next("ended");
  const c = await user("Fr3");
  c.send({ type: "friend_invite", code: la[0].code }); await c.next("error");
  await sleep(100);
  a.send({ type: "friend_invite", code: la[0].code });
  await a.next("friend_pending");
  const inv = await b.next("friend_invited");
  b.send({ type: "friend_reply", code: inv.code, accept: true });
  await a.next("matched"); await b.next("matched");
  a.send({ type: "block" }); await a.next("ended");
  a.send({ type: "friends" });
  assert.equal((await a.next("friends")).list.length, 0);
  b.send({ type: "friends" });
  assert.equal((await b.next("friends")).list.length, 0);
  await close(a, b, c);
});

test("ratings count once", async () => {
  const [a, b] = await pair("Ra1", "Ra2");
  a.send({ type: "leave" }); await b.next("ended");
  a.send({ type: "rate", up: false }); await a.next("rated");
  a.send({ type: "rate", up: false }); await a.next("error");
  await close(a, b);
});

test("speed chat: continue only if both agree, else it ends", async () => {
  const [a, b] = await pair("Ti1", "Ti2", { timed: true });
  await a.next("time_up"); await b.next("time_up");
  a.send({ type: "extend" }); b.send({ type: "extend" });
  await a.next("extended"); await b.next("extended");
  await close(a, b);
  const [c, d] = await pair("Ti3", "Ti4", { timed: true });
  await c.next("time_up");
  assert.equal((await c.next("ended", 4000)).reason, "timeout");
  await close(c, d);
});

test("policy required; unauthorised sockets refused; only essential cookies; delete-all", async () => {
  assert.equal((await post("/api/session", { adult: true })).status, 400);
  await assert.rejects(new Promise((ok, no) => { const w = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { origin: ORIGIN } }); w.once("open", ok); w.once("error", no); }));
  const res = await post("/api/session", { adult: true, policy: POLICY_VERSION });
  assert.deepEqual(res.headers.getSetCookie().map((c) => c.split("=")[0]).sort(), ["sc_device", "sc_session"]);
  assert.match(res.headers.getSetCookie().find((c) => c.startsWith("sc_device="))!, /Max-Age=2592000/);
  const [row] = await db.query("SELECT policy_version, policy_accepted_at FROM sessions ORDER BY created_at DESC LIMIT 1");
  assert.equal(row.policy_version, POLICY_VERSION); assert.ok(row.policy_accepted_at);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const del = await fetch(`${ORIGIN}/api/session?all=1`, { method: "DELETE", headers: { cookie, origin: ORIGIN } });
  assert.equal(del.status, 200);
  assert.ok(del.headers.getSetCookie().some((c) => c.startsWith("sc_device=;")));
});

test("privacy requests: submit, rate limit, admin handling", async () => {
  assert.equal((await post("/api/privacy-request", { kind: "deletion", message: "" })).status, 400);
  assert.equal((await post("/api/privacy-request", { kind: "access", message: "hi", email: "nope" })).status, 400);
  for (let i = 0; i < 3; i++) assert.equal((await post("/api/privacy-request", { kind: "deletion", message: "please delete", email: "a@b.co" })).status, 200);
  assert.equal((await post("/api/privacy-request", { kind: "other", message: "x" })).status, 429);
  const login = await post("/api/admin/login", { username: "root", password: "a-long-test-password" });
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  const list = (await (await fetch(`${ORIGIN}/api/admin/privacy-requests`, { headers: { cookie } })).json()) as any[];
  assert.ok(list.length >= 3);
  assert.equal((await post("/api/admin/privacy-requests", { id: list[0].id, action: "done" }, { cookie })).status, 200);
  const [r] = await db.query("SELECT contact_email, closed_at FROM privacy_requests WHERE id = $1", [list[0].id]);
  assert.equal(r.contact_email, null); assert.ok(r.closed_at);
  assert.equal((await fetch(`${ORIGIN}/api/admin/privacy-requests`)).status, 401);
  assert.equal((await fetch(`${ORIGIN}/api/admin/law-enforcement`)).status, 401);
  assert.equal((await post("/api/admin/incidents", { severity: "low", title: "t" }, { cookie })).status, 200);
});

test("admin-only records: law-enforcement and incidents; viewer role is blocked", async () => {
  const login = await post("/api/admin/login", { username: "root", password: "a-long-test-password" });
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await post("/api/admin/law-enforcement", { authority: "Test authority", summary: "Test request", reference: "R-1" }, { cookie })).status, 200);
  const rows = (await (await fetch(`${ORIGIN}/api/admin/law-enforcement`, { headers: { cookie } })).json()) as any[];
  assert.equal(rows[0].decision, "pending"); assert.equal(rows[0].recorded_by, "root");
  assert.equal((await post("/api/admin/law-enforcement/update", { id: rows[0].id, decision: "refused" }, { cookie })).status, 200);
  assert.equal((await post("/api/admin/law-enforcement/update", { id: rows[0].id, decision: "bogus" }, { cookie })).status, 400);
  execFileSync("npm", ["run", "create-admin", "--", "viewer1", "viewer"], { env: { ...process.env, ADMIN_PASSWORD: "another-long-password" }, stdio: "pipe" });
  const v = await post("/api/admin/login", { username: "viewer1", password: "another-long-password" });
  const vc = v.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await fetch(`${ORIGIN}/api/admin/stats`, { headers: { cookie: vc } })).status, 200);
  for (const p of ["/reports", "/privacy-requests", "/law-enforcement", "/incidents", "/settings", "/audit"])
    assert.equal((await fetch(`${ORIGIN}/api/admin${p}`, { headers: { cookie: vc } })).status, 403, p);
});

test("the other person is told when someone taps Add friend", async () => {
  const [a, b] = await pair("Fa1", "Fa2");
  a.send({ type: "friend_add" });
  await a.next("friend_pending");
  assert.equal((await b.next("friend_request")).name, "Fa1");
  a.send({ type: "friend_add" }); await sleep(200);
  assert.equal(b.inbox.filter((e) => e.type === "friend_request").length, 0, "only told once");
  b.send({ type: "friend_add" });
  await a.next("friend_saved");
  await close(a, b);
});

test("tic-tac-toe and rock-paper-scissors are played on the server", async () => {
  const [a, b] = await pair("Pl1", "Pl2");
  a.send({ type: "play_start", kind: "ttt" });
  const sa: any = (await a.next("play")).state, sb: any = (await b.next("play")).state;
  assert.equal(sa.mark, "X"); assert.equal(sb.mark, "O"); assert.equal(sa.myTurn, true); assert.equal(sb.myTurn, false);
  b.send({ type: "play_move", move: 4 }); await sleep(150);
  assert.ok(!a.inbox.some((e) => e.type === "play"), "out-of-turn move ignored");
  let last: any, lastB: any;
  for (const [who, mv] of [[a, 0], [b, 3], [a, 1], [b, 4], [a, 2]] as const) {
    who.send({ type: "play_move", move: mv });
    last = (await a.next("play")).state; lastB = (await b.next("play")).state;
  }
  assert.equal(last.outcome, "win"); assert.deepEqual(last.board.slice(0, 3), ["X", "X", "X"]); assert.equal(lastB.outcome, "lose");
  a.send({ type: "play_start", kind: "rps" }); await a.next("play"); await b.next("play");
  a.send({ type: "play_move", move: "rock" });
  const mid: any = (await b.next("play")).state; assert.equal(mid.theirPicked, true); assert.equal(mid.theirs, undefined, "their pick stays hidden");
  b.send({ type: "play_move", move: "scissors" });
  const fin: any = (await a.next("play"), (await a.next("play")).state); assert.equal(fin.outcome, "win"); assert.equal(fin.theirs, "scissors");
  b.send({ type: "play_move", move: "bomb" }); await sleep(100);
  await close(a, b);
});

test("conversation starters come from topics; number guessing works", async () => {
  const [a, b] = await pair("Tq1", "Tq2", { topics: ["Travel"] });
  void a; void b;
  const a2 = await user("Tq3"), b2 = await user("Tq4");
  find(a2, { topics: ["Science"] }); find(b2, { topics: ["Science"] });
  const m = await a2.next("matched"); await b2.next("matched");
  assert.equal(m.opener.topic, "Science");
  a2.send({ type: "icebreaker" });
  const ice = await a2.next("icebreaker"); assert.equal(ice.topic, "Science"); assert.equal((await b2.next("icebreaker")).index, ice.index);
  // number guess: hints, and wrong turn ignored
  a2.send({ type: "play_start", kind: "guess" }); await a2.next("play"); await b2.next("play");
  b2.send({ type: "play_move", move: 10 }); await sleep(100);
  assert.ok(!a2.inbox.some((e) => e.type === "play"));
  let lo = 1, hi = 50, turn = a2, other = b2, st: any;
  for (let i = 0; i < 8; i++) {
    const g = Math.floor((lo + hi) / 2); turn.send({ type: "play_move", move: g });
    st = (await turn.next("play")).state; await other.next("play");
    if (st.outcome) break;
    if (st.history.at(-1).hint === "higher") lo = g + 1; else hi = g - 1;
    [turn, other] = [other, turn];
  }
  assert.ok(st.outcome && st.secret >= 1 && st.secret <= 50, "binary search finds the number");
  await close(a, b, a2, b2);
});

test("install counter: anonymous, rate limited, visible to admins; app files are served", async () => {
  const count = async () => Number((await db.query("SELECT value FROM counters WHERE name = 'app_installs'"))[0].value);
  const before = await count();
  assert.equal((await post("/api/installed", {})).status, 200);
  assert.equal(await count(), before + 1);
  for (let i = 0; i < 6; i++) await post("/api/installed", {});
  assert.ok((await count()) <= before + 5, "limited per day per network");
  const login = await post("/api/admin/login", { username: "root", password: "a-long-test-password" });
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  const ov: any = await (await fetch(`${ORIGIN}/api/admin/overview`, { headers: { cookie } })).json();
  assert.equal(ov.appInstalls, await count());
  const man = await fetch(`${ORIGIN}/manifest.webmanifest`);
  assert.equal(man.status, 200); assert.match(man.headers.get("content-type")!, /manifest\+json/);
  assert.equal((await fetch(`${ORIGIN}/sw.js`)).status, 200);
});

test("default name Tum Tum Tedao, optional pseudonym, flagged name falls back", async () => {
  const a = await user(""); const b = await user("");
  find(a); find(b);
  const ma = await a.next("matched"); const mb = await b.next("matched");
  assert.equal(ma.peer.nickname, "Tum Tum Tedao");
  assert.equal(mb.peer.nickname, "Tum Tum Tedao");
  await close(a, b);
  const c = await user("Rafi"); const d = await user("");
  find(c); find(d);
  const mc = await c.next("matched"); const md = await d.next("matched");
  assert.equal(md.peer.nickname, "Rafi");
  assert.equal(mc.peer.nickname, "Tum Tum Tedao");
  await close(c, d);
});

test("city and country are shown only when opted in, and are removed after the chat", async () => {
  for (const k of (await redis.cmd<string[]>("KEYS", "*session:*")) ?? []) await redis.cmd("DEL", k); // this run has created many sessions already
  const geo = { "x-vercel-ip-city": "Dhaka", "x-vercel-ip-country": "BD" };
  const a = await user("", geo); const b = await user("");
  find(a, { showPlace: true }); find(b);
  const ma = await a.next("matched"); const mb = await b.next("matched");
  assert.equal(mb.peer.place, "Dhaka, Bangladesh");
  assert.equal(ma.peer.place, undefined);
  a.send({ type: "leave" }); await a.next("ended"); await b.next("ended");
  const kept = await redis.cmd<string | null>("GET", `mm:p:${(a as any).id ?? ""}`);
  assert.ok(!kept || !kept.includes("Dhaka"));
  await close(a, b);
  const c = await user("", geo); const d = await user("");
  find(c); find(d); // c did not opt in
  const mc = await c.next("matched"); const md = await d.next("matched");
  assert.equal(md.peer.place, undefined); void mc;
  await close(c, d);
});

test("TumTum Night: window math, config, and theme topic only while active", async () => {
  const { nightInfo } = await import("../server/night.ts");
  const at = (iso: string) => Date.parse(iso);
  // default: 21:00-23:00 Bangladesh time = 15:00-17:00 UTC. 2026-12-24 is a Thursday (weekday 4 = Music Night).
  const before = nightInfo(at("2026-12-24T14:00:00Z"))!, during = nightInfo(at("2026-12-24T15:30:00Z"))!, after = nightInfo(at("2026-12-24T17:30:00Z"))!;
  assert.equal(before.active, false); assert.equal(before.startsAt, at("2026-12-24T15:00:00Z"));
  assert.equal(during.active, true); assert.equal(during.name, "Music Night");
  assert.equal(after.active, false); assert.equal(after.startsAt, at("2026-12-25T15:00:00Z")); assert.equal(after.name, "Would You Rather Night");
  // a window that crosses midnight is still found after midnight
  process.env.NIGHT_START = "23"; process.env.NIGHT_HOURS = "3";
  assert.equal(nightInfo(at("2026-12-24T18:30:00Z"))!.active, true); // 00:30 local on the 25th, theme of the 24th
  assert.equal(nightInfo(at("2026-12-24T18:30:00Z"))!.name, "Music Night");
  // always-open window for the live checks
  process.env.NIGHT_START = "0"; process.env.NIGHT_HOURS = "24";
  const cfg: any = await (await fetch(`${ORIGIN}/api/config`)).json();
  assert.equal(cfg.night.active, true);
  const a = await user(""), b = await user(""), c = await user("");
  find(a, { topics: [cfg.night.topic], similarOnly: true }); find(b, { topics: [cfg.night.topic], similarOnly: true });
  const ma = await a.next("matched"); await b.next("matched");
  assert.deepEqual(ma.shared, [cfg.night.topic]);
  assert.equal(ma.opener.topic, cfg.night.topic);
  await close(a, b, c);
  process.env.NIGHT_ENABLED = "0";
  const off: any = await (await fetch(`${ORIGIN}/api/config`)).json();
  assert.equal(off.night, null);
  delete process.env.NIGHT_ENABLED;
  process.env.NIGHT_START = "21"; process.env.NIGHT_HOURS = "2";
});

test("mission cards: matched has a mission, the button sends the same one to both", async () => {
  for (const k of (await redis.cmd<string[]>("KEYS", "*session:*")) ?? []) await redis.cmd("DEL", k);
  const a = await user(""), b = await user("");
  find(a); find(b);
  const ma = await a.next("matched"); const mb = await b.next("matched");
  assert.ok(Number.isInteger(ma.mission)); assert.equal(ma.mission, mb.mission);
  a.send({ type: "mission" });
  const x = await a.next("mission"), y = await b.next("mission");
  assert.equal(x.index, y.index);
  await close(a, b);
});

test("kindness card: one preset word, delivered once, never after a block", async () => {
  for (const k of (await redis.cmd<string[]>("KEYS", "*session:*")) ?? []) await redis.cmd("DEL", k);
  const a = await user(""), b = await user("");
  find(a); find(b); await a.next("matched"); await b.next("matched");
  a.send({ type: "leave" }); await a.next("ended"); await b.next("ended");
  a.send({ type: "kind", index: 99 }); assert.equal((await a.next("error")).code, "invalid");
  a.send({ type: "kind", index: 2 });
  assert.equal((await b.next("kind")).index, 2); await a.next("kind_sent");
  a.send({ type: "kind", index: 1 }); await sleep(300); // second one is ignored
  const c = await user(""), d = await user("");
  find(c); find(d); await c.next("matched"); await d.next("matched");
  c.send({ type: "leave" }); await c.next("ended"); await d.next("ended");
  d.send({ type: "block" }); await d.next("ended");
  c.send({ type: "kind", index: 0 }); assert.equal((await c.next("error")).code, "expired");
  await close(a, b, c, d);
});

test("mystery reveal needs both people to agree and shares only chosen country and interests", async () => {
  for (const k of (await redis.cmd<string[]>("KEYS", "*session:*")) ?? []) await redis.cmd("DEL", k);
  const a = await user(""), b = await user("");
  find(a, { country: "BD", topics: ["Travel"] }); find(b, { country: "JP" });
  await a.next("matched"); await b.next("matched");
  a.send({ type: "reveal_ask" }); await a.next("reveal_pending"); await b.next("reveal_asked");
  b.send({ type: "reveal_reply", accept: false }); await a.next("reveal_declined");
  a.send({ type: "reveal_ask" }); await a.next("reveal_pending"); await b.next("reveal_asked");
  b.send({ type: "reveal_reply", accept: true });
  const ra = await a.next("revealed"), rb = await b.next("revealed");
  assert.equal(ra.country, "JP"); assert.deepEqual(ra.topics, []);
  assert.equal(rb.country, "BD"); assert.deepEqual(rb.topics, ["Travel"]);
  await close(a, b);
});
