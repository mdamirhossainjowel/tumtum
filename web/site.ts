// Operator details are injected at build time from environment variables (see .env.example).
// Anything not set renders as a visible placeholder: nothing here is invented.
declare const __SITE__: { operator: string; country: string; email: string; privacyEmail: string };
const raw = typeof __SITE__ !== "undefined" ? __SITE__ : (globalThis as any).__SITE__ ?? { operator: "", country: "", email: "", privacyEmail: "" };
export const SITE = {
  operator: raw.operator || "[OPERATOR NAME — NOT SET]",
  country: raw.country || "[COUNTRY — NOT SET]",
  email: raw.email || "[CONTACT EMAIL — NOT SET]",
  privacyEmail: raw.privacyEmail || raw.email || "[PRIVACY EMAIL — NOT SET]",
  configured: Boolean(raw.operator && raw.country && raw.email),
};
