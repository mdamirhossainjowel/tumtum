import { createApp } from "./app.ts";
import { config } from "./config.ts";

const app = await createApp();
app.server.listen(config.port, () => console.log(`TumTum on ${config.origin} (port ${config.port})`));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => app.close().then(() => process.exit(0)));
