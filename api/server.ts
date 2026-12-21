// Vercel Function entry: serves the whole app (pages, /api/*, and the /ws WebSocket).
// Vercel needs Fluid compute for WebSockets (default on new projects).
import { createApp } from "../server/app.ts";

const app = await createApp();
export default app.server;
