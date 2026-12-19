// Minimal PostgreSQL wire-protocol client (parameterised queries, SCRAM auth, optional TLS).
// Swap for the `pg` package when it can be installed; only query() and exec() are used elsewhere.
import net from "node:net";
import tls from "node:tls";
import crypto from "node:crypto";

type Row = Record<string, any>;
const int32 = (n: number) => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
const int16 = (n: number) => { const b = Buffer.alloc(2); b.writeInt16BE(n); return b; };
const cstr = (s: string) => Buffer.from(s + "\0");
const msg = (type: string, ...parts: Buffer[]) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from(type), int32(body.length + 4), body]);
};
const hmac = (k: crypto.BinaryLike, d: string) => crypto.createHmac("sha256", k).update(d).digest();

class Conn {
  private sock!: net.Socket;
  private buf = Buffer.alloc(0);
  private handler: (type: string, body: Buffer) => void = () => {};
  private fail: (e: Error) => void = () => {};
  dead = false;

  static async open(url: string): Promise<Conn> {
    const c = new Conn();
    const u = new URL(url);
    const user = decodeURIComponent(u.username);
    const password = decodeURIComponent(u.password);
    const host = u.searchParams.get("host") ?? u.hostname;
    const port = Number(u.port || 5432);
    let sock: net.Socket = host.startsWith("/") ? net.connect(`${host}/.s.PGSQL.${port}`) : net.connect(port, host);
    await new Promise<void>((ok, no) => { sock.once("connect", () => ok()); sock.once("error", no); });
    if (u.searchParams.get("sslmode") === "require") {
      sock.write(Buffer.concat([int32(8), int32(80877103)]));
      const answer = await new Promise<Buffer>((ok) => sock.once("data", ok));
      if (answer.toString() !== "S") throw new Error("server refused TLS");
      sock = tls.connect({ socket: sock, servername: host });
      await new Promise<void>((ok, no) => { sock.once("secureConnect", () => ok()); sock.once("error", no); });
    }
    c.sock = sock;
    sock.on("data", (d: Buffer) => c.read(d));
    const lost = () => { c.dead = true; c.fail(new Error("postgres connection lost")); };
    sock.on("error", lost).on("close", lost);
    const params = Buffer.concat([int32(196608), cstr("user"), cstr(user), cstr("database"), cstr(u.pathname.slice(1) || user), cstr("")]);
    await c.run(Buffer.concat([int32(params.length + 4), params]), password, user);
    return c;
  }
  private read(d: Buffer) {
    this.buf = Buffer.concat([this.buf, d]);
    while (this.buf.length >= 5) {
      const len = this.buf.readInt32BE(1) + 1;
      if (this.buf.length < len) break;
      const type = String.fromCharCode(this.buf[0]);
      const body = this.buf.subarray(5, len);
      this.buf = this.buf.subarray(len);
      this.handler(type, body);
    }
  }
  run(request: Buffer, password = "", _user = ""): Promise<Row[]> {
    return new Promise((resolve, reject) => {
      if (this.dead) return reject(new Error("postgres connection lost"));
      let cols: { name: string; oid: number }[] = [];
      const rows: Row[] = [];
      let error: Error | undefined;
      let first = "", nonce = "", serverSig = "";
      this.fail = reject;
      this.handler = (type, body) => {
        if (type === "R") {
          const code = body.readInt32BE(0);
          if (code === 3) this.sock.write(msg("p", cstr(password)));
          else if (code === 10) {
            nonce = crypto.randomBytes(18).toString("base64");
            first = `n=,r=${nonce}`;
            const data = Buffer.from("n,," + first);
            this.sock.write(msg("p", cstr("SCRAM-SHA-256"), int32(data.length), data));
          } else if (code === 11) {
            const server = body.subarray(4).toString();
            const a = Object.fromEntries(server.split(",").map((p) => [p[0], p.slice(2)]));
            if (!a.r.startsWith(nonce)) return reject(new Error("SCRAM nonce mismatch"));
            const salted = crypto.pbkdf2Sync(password, Buffer.from(a.s, "base64"), Number(a.i), 32, "sha256");
            const clientKey = hmac(salted, "Client Key");
            const stored = crypto.createHash("sha256").update(clientKey).digest();
            const final = `c=biws,r=${a.r}`;
            const authMsg = `${first},${server},${final}`;
            const sig = hmac(stored, authMsg);
            const proof = Buffer.from(clientKey.map((x, i) => x ^ sig[i])).toString("base64");
            serverSig = hmac(hmac(salted, "Server Key"), authMsg).toString("base64");
            this.sock.write(msg("p", Buffer.from(`${final},p=${proof}`)));
          } else if (code === 12) {
            if (body.subarray(4).toString() !== `v=${serverSig}`) reject(new Error("SCRAM server signature mismatch"));
          } else if (code !== 0) reject(new Error(`unsupported postgres auth method ${code}`));
        } else if (type === "T") {
          let o = 2;
          cols = Array.from({ length: body.readInt16BE(0) }, () => {
            const end = body.indexOf(0, o);
            const col = { name: body.toString("utf8", o, end), oid: body.readInt32BE(end + 7) };
            o = end + 19;
            return col;
          });
        } else if (type === "D") {
          let o = 2;
          const row: Row = {};
          for (const col of cols) {
            const len = body.readInt32BE(o);
            o += 4;
            if (len < 0) { row[col.name] = null; continue; }
            const v = body.toString("utf8", o, o + len);
            o += len;
            row[col.name] = col.oid === 16 ? v === "t" : col.oid === 23 || col.oid === 20 ? Number(v)
              : col.oid === 3802 || col.oid === 114 ? JSON.parse(v) : v;
          }
          rows.push(row);
        } else if (type === "E") {
          const fields = body.toString().split("\0");
          error = new Error(fields.find((f) => f[0] === "M")?.slice(1) ?? "postgres error");
          if (password) reject(error);
        } else if (type === "Z") {
          error ? reject(error) : resolve(rows);
        }
      };
      this.sock.write(request);
    });
  }
  close() { this.sock.end(msg("X")); }
}

export class Db {
  private idle: Conn[] = [];
  private waiting: (() => void)[] = [];
  private size = 0;
  private url: string;
  private max: number;
  constructor(url: string, max = 5) { this.url = url; this.max = max; }

  private async use(request: Buffer): Promise<Row[]> {
    while (!this.idle.length && this.size >= this.max) await new Promise<void>((r) => this.waiting.push(r));
    let c = this.idle.pop();
    if (c?.dead) { this.size--; c = undefined; }
    if (!c) {
      this.size++;
      try { c = await Conn.open(this.url); }
      catch (e) { this.size--; this.waiting.shift()?.(); throw e; }
    }
    try { return await c.run(request); }
    finally {
      if (c.dead) this.size--; else this.idle.push(c);
      this.waiting.shift()?.();
    }
  }
  query<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    const values = params.flatMap((p) => {
      if (p === null || p === undefined) return [int32(-1)];
      const b = Buffer.from(typeof p === "object" ? JSON.stringify(p) : String(p));
      return [int32(b.length), b];
    });
    return this.use(Buffer.concat([
      msg("P", cstr(""), cstr(sql), int16(0)),
      msg("B", cstr(""), cstr(""), int16(0), int16(params.length), ...values, int16(0)),
      msg("D", Buffer.from("P"), cstr("")),
      msg("E", cstr(""), int32(0)),
      msg("S"),
    ])) as Promise<T[]>;
  }
  /** Multi-statement SQL without parameters (migrations). */
  exec(sql: string) { return this.use(msg("Q", cstr(sql))); }
  close() { this.idle.splice(0).forEach((c) => c.close()); this.size = 0; }
}
