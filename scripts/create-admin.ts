import { Db } from "../server/db.ts";
import { config } from "../server/config.ts";
import { hashPassword } from "../server/admin.ts";

const [username, role = "admin"] = process.argv.slice(2);
const password = process.env.ADMIN_PASSWORD ?? "";
if (!username || password.length < 12) {
  console.error("Usage: ADMIN_PASSWORD=<12+ chars> npm run create-admin -- <username> [viewer|moderator|admin]");
  process.exit(1);
}
const db = new Db(config.databaseUrl, 1);
await db.query(`INSERT INTO admin_users (username, password_hash, role) VALUES ($1,$2,$3)
  ON CONFLICT (username) DO UPDATE SET password_hash = $2, role = $3`, [username, await hashPassword(password), role]);
console.log(`saved ${role} ${username}`);
db.close();
