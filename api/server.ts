// Vercel Function entry: serves the whole app (pages, /api/*, and the /ws WebSocket).
// Vercel needs Fluid compute for WebSockets (default on new projects).
// @ts-ignore built by scripts/build.ts (esbuild bundle of server/app.ts)
import { createApp } from "../dist-server/app.mjs";

const app = await createApp();
export default app.server;
