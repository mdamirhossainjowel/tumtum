import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import * as esbuild from "esbuild";
import { compile } from "tailwindcss";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { POLICY_VERSION } from "../shared/protocol.ts";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");
const site = { operator: process.env.OPERATOR_NAME ?? "", country: process.env.OPERATOR_COUNTRY ?? "", email: process.env.CONTACT_EMAIL ?? "", privacyEmail: process.env.PRIVACY_EMAIL ?? "" };
(globalThis as any).__SITE__ = site;
const { Home, Doc } = await import("../web/pages.tsx");
const { SLUGS, LEGAL } = await import("../web/legal.ts");
const LEGAL_TITLES: Record<string, string> = Object.fromEntries(SLUGS.map((k: string) => [k, LEGAL[k].title]));
void POLICY_VERSION;
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, "assets"), { recursive: true });
for (const f of fs.readdirSync("web/pwa")) fs.copyFileSync(path.join("web/pwa", f), path.join(dist, f));
for (const f of fs.readdirSync("web/assets")) fs.copyFileSync(path.join("web/assets", f), path.join(dist, "assets", f));

await esbuild.build({
  entryPoints: [path.join(root, "web/main.tsx")], bundle: true, minify: true, format: "esm", jsx: "automatic",
  outfile: path.join(dist, "assets/app.js"),
  define: { "process.env.NODE_ENV": '"production"', __SITE__: JSON.stringify(site) },
});

// Tailwind: collect candidate class names from the sources and compile.
const web = path.join(root, "web");
const candidates = fs.readdirSync(web).filter((f) => f.endsWith(".tsx"))
  .flatMap((f) => fs.readFileSync(path.join(web, f), "utf8").split(/[\s"'`{}<>;=]+/));
const css = await compile(fs.readFileSync(path.join(web, "styles.css"), "utf8"), {
  loadStylesheet: async (id: string) => {
    const file = require.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
    return { content: fs.readFileSync(file, "utf8"), base: path.dirname(file), path: file };
  },
});
fs.writeFileSync(path.join(dist, "assets/app.css"), css.build([...new Set(candidates)]));

const description = "Anonymous text chat with strangers around the world. Adults only.";
function page(route: string, title: string, body: string, index = true) {
  fs.mkdirSync(path.join(dist, route), { recursive: true });
  fs.writeFileSync(path.join(dist, route, "index.html"), `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${description}">
${index ? "" : '<meta name="robots" content="noindex">'}<link rel="icon" type="image/png" href="/assets/favicon.png"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png"><meta name="theme-color" content="#160a34"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:image" content="/assets/og.jpg"><link rel="stylesheet" href="/assets/app.css"></head>
<body><div id="root">${body}</div><script type="module" src="/assets/app.js"></script></body></html>`);
}
page("", "TumTum — Meet someone new", renderToString(createElement(Home)));
for (const name of SLUGS)
  page(name, `${LEGAL_TITLES[name]} — TumTum`, renderToString(createElement(Doc, { name })));
page("chat", "Chat — TumTum", "", false);
page("admin", "Admin — TumTum", "", false);
// Server bundle for Vercel (api/server.ts imports it); harmless elsewhere.
await esbuild.build({
  entryPoints: [path.resolve(import.meta.dirname, "../server/app.ts")],
  outfile: path.resolve(import.meta.dirname, "../dist-server/app.mjs"),
  bundle: true, platform: "node", format: "esm", target: "node22",
  external: ["bufferutil", "utf-8-validate"],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: "error",
});
console.log("built dist/");
