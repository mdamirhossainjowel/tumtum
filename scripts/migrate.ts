import fs from "node:fs";
import path from "node:path";
import { Db } from "../server/db.ts";
import { config } from "../server/config.ts";

const db = new Db(config.databaseUrl, 1);
const dir = path.resolve(import.meta.dirname, "../migrations");
await db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)");
const done = new Set((await db.query("SELECT name FROM schema_migrations")).map((r) => r.name));
for (const name of fs.readdirSync(dir).sort()) {
  if (done.has(name)) continue;
  // one simple-query message = one implicit transaction
  await db.exec(`${fs.readFileSync(path.join(dir, name), "utf8")};\nINSERT INTO schema_migrations VALUES ('${name.replace(/'/g, "")}');`);
  console.log("applied", name);
}
db.close();
