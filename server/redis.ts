// Minimal Redis (RESP2) client: commands, EVAL and pub/sub.
import net from "node:net";
import tls from "node:tls";

type Pending = { resolve: (v: any) => void; reject: (e: Error) => void };

export class Redis {
  private sock?: net.Socket;
  private buf = Buffer.alloc(0);
  private pending: Pending[] = [];
  private closed = false;
  private channels = new Set<string>();
  onMessage: (channel: string, data: string) => void = () => {};
  private url: string;
  constructor(url: string) { this.url = url; }

  private connect() {
    const u = new URL(this.url);
    const opts = { host: u.hostname, port: Number(u.port || 6379) };
    const sock = u.protocol === "rediss:" ? tls.connect({ ...opts, servername: u.hostname }) : net.connect(opts);
    this.sock = sock;
    this.buf = Buffer.alloc(0);
    sock.on("data", (d: Buffer) => this.read(d));
    sock.on("error", (e) => console.error(`redis ${u.protocol}//${u.hostname}:${opts.port}:`, e.message));
    sock.on("close", () => {
      this.sock = undefined;
      this.pending.splice(0).forEach((p) => p.reject(new Error("redis connection lost")));
      if (!this.closed && this.channels.size) setTimeout(() => !this.sock && !this.closed && this.connect(), 500);
    });
    const startup: string[][] = [];
    if (u.password) startup.push(["AUTH", ...(u.username ? [u.username] : []), decodeURIComponent(u.password)]);
    if (u.pathname.length > 1) startup.push(["SELECT", u.pathname.slice(1)]);
    if (this.channels.size) startup.push(["SUBSCRIBE", ...this.channels]);
    for (const c of startup) {
      if (c[0] !== "SUBSCRIBE") this.pending.push({ resolve() {}, reject() {} });
      this.write(c);
    }
  }
  private write(args: (string | number)[]) {
    let out = `*${args.length}\r\n`;
    for (const a of args) out += `$${Buffer.byteLength(String(a))}\r\n${a}\r\n`;
    this.sock!.write(out);
  }
  private parse(pos: number): [any, number] | null {
    const end = this.buf.indexOf("\r\n", pos);
    if (end < 0) return null;
    const type = String.fromCharCode(this.buf[pos]);
    const head = this.buf.toString("utf8", pos + 1, end);
    let next = end + 2;
    if (type === "+") return [head, next];
    if (type === "-") return [new Error(head), next];
    if (type === ":") return [Number(head), next];
    const n = Number(head);
    if (n < 0) return [null, next];
    if (type === "$") {
      if (this.buf.length < next + n + 2) return null;
      return [this.buf.toString("utf8", next, next + n), next + n + 2];
    }
    const arr: any[] = [];
    for (let i = 0; i < n; i++) {
      const item = this.parse(next);
      if (!item) return null;
      arr.push(item[0]);
      next = item[1];
    }
    return [arr, next];
  }
  private read(chunk: Buffer) {
    this.buf = Buffer.concat([this.buf, chunk]);
    let item: [any, number] | null;
    while (this.buf.length && (item = this.parse(0))) {
      const [value, used] = item;
      this.buf = this.buf.subarray(used);
      if (this.channels.size && Array.isArray(value)) {
        if (value[0] === "message") this.onMessage(value[1], value[2]);
        else if (value[0] === "subscribe") this.pending.shift()?.resolve(value);
        continue;
      }
      const p = this.pending.shift();
      if (value instanceof Error) p?.reject(value);
      else p?.resolve(value);
    }
  }
  cmd<T = any>(...args: (string | number)[]): Promise<T> {
    if (!this.sock) this.connect();
    return new Promise((resolve, reject) => {
      this.pending.push({ resolve, reject });
      this.write(args);
    });
  }
  subscribe(channel: string) {
    if (!this.sock) this.connect();
    this.channels.add(channel);
    return new Promise((resolve, reject) => {
      this.pending.push({ resolve, reject });
      this.write(["SUBSCRIBE", channel]);
    });
  }
  eval<T = any>(script: string, keys: string[], args: (string | number)[] = []) {
    return this.cmd<T>("EVAL", script, keys.length, ...keys, ...args);
  }
  close() { this.closed = true; this.sock?.destroy(); }
}
