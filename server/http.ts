import crypto from "node:crypto";
import type http from "node:http";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export function send(res: http.ServerResponse, status: number, body: unknown, headers: Record<string, string | string[]> = {}) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}
export async function readJson(req: http.IncomingMessage): Promise<any> {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new HttpError(415, "Send JSON");
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 20000) throw new HttpError(413, "Too large");
  }
  try { return JSON.parse(data) ?? {}; } catch { throw new HttpError(400, "Invalid JSON"); }
}
export const cookies = (req: http.IncomingMessage): Record<string, string> =>
  Object.fromEntries((req.headers.cookie ?? "").split(";").map((c) => c.trim().split("=")).filter((p) => p.length === 2));
