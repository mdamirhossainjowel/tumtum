import { useState, type ReactNode } from "react";

/** Fetch + parse JSON without ever showing raw parser/network errors to people. */
export async function safeFetch(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: any }> {
  let r: Response;
  try { r = await fetch(url, init); } catch { return { ok: false, status: 0, data: { error: "Can't reach TumTum. Please check your internet connection and try again." } }; }
  let data: any = null;
  try { data = await r.json(); } catch { /* not JSON */ }
  if (!data) data = { error: "Something went wrong on our side. Please try again in a moment." };
  return { ok: r.ok, status: r.status, data };
}
import { useT } from "./i18n.ts";
import { InstallButton } from "./install.tsx";

export const LEGAL_LINKS: [string, string][] = [["/privacy-policy", "Privacy Policy"], ["/terms", "Terms of Service"], ["/community-guidelines", "Community Guidelines"], ["/age-safety", "Age & Safety"], ["/cookie-policy", "Cookie Policy"], ["/copyright-policy", "Copyright Policy"], ["/contact", "Contact"]];
export function LegalLinks() {
  const t = useT();
  return <footer className="border-t border-line px-4 py-6 text-center text-xs text-muted"><p className="mb-2">{t("Made just for fun. Free, no ads, not a business. We do not store your chats.")}</p>{LEGAL_LINKS.map(([h, l]) => <a key={h} href={h} className="mx-2 inline-block py-1 underline">{t(l)}</a>)}</footer>;
}

export const Logo = () => (
  <a href="/" className="flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight">
    <img src="/assets/tumtum-mark.png" alt="" width={36} height={36} className="h-9 w-9 rounded-xl" />
    <span className="max-[359px]:hidden">TumTum</span>
  </a>
);

export function Avatar({ seed, size = 40 }: { seed: string; size?: number }) {
  const n = parseInt(seed.slice(0, 8) || "0", 16);
  const hue = n % 360;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0 rounded-full">
      <rect width="40" height="40" fill={`hsl(${hue} 65% 55%)`} />
      <circle cx={10 + (n % 20)} cy={8 + ((n >> 5) % 10)} r={14} fill={`hsl(${(hue + 60) % 360} 70% 70%)`} opacity=".7" />
      <circle cx="15" cy="21" r="2.5" fill="#15132b" /><circle cx="26" cy="21" r="2.5" fill="#15132b" />
      <path d={n & 1 ? "M15 28q5 5 11 0" : "M16 29h9"} stroke="#15132b" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** Light / dark switch. Remembered on this device only; without a choice the phone's setting is used. */
function ThemeToggle() {
  const t = useT();
  const read = () => { try { return localStorage.getItem("sc_theme"); } catch { return null; } };
  const dark = () => document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  const [isDark, setIsDark] = useState(() => typeof document !== "undefined" && (read() ? read() === "dark" : dark()));
  return <button type="button" className="btn-ghost !px-2.5 !py-1.5" aria-label={t(isDark ? "Switch to light theme" : "Switch to dark theme")} title={t(isDark ? "Light theme" : "Dark theme")}
    onClick={() => { const next = isDark ? "light" : "dark"; document.documentElement.dataset.theme = next; try { localStorage.setItem("sc_theme", next); } catch { /* ignore */ } setIsDark(!isDark); }}>{isDark ? "☀️" : "🌙"}</button>;
}

export function Layout({ children, online, compact }: { children: ReactNode; online?: number; compact?: boolean }) {
  const t = useT();
  return (
    <div className={compact ? "flex h-dvh flex-col overflow-hidden" : "flex min-h-dvh flex-col"}>
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2">{t("Skip to content")}</a>
      <header className="border-b border-line">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-x-6 px-3 py-2 sm:px-4 sm:py-3">
          <Logo />
          <nav className="hidden gap-5 text-sm text-muted sm:flex">
            <a href="/" className="hover:text-ink">{t("Home")}</a>
            <a href="/#how" className="hover:text-ink">{t("How It Works")}</a>
            <a href="/community-guidelines" className="hover:text-ink">{t("Safety")}</a>
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-2 text-sm text-muted sm:gap-3">
            {online !== undefined && (
              <span className="flex items-center gap-1.5 whitespace-nowrap" role="status"><span className="h-2 w-2 rounded-full bg-emerald-500" />{online}<span> {t("online")}</span></span>
            )}
            <ThemeToggle />
            <InstallButton />
          </div>
        </div>
      </header>
      <main id="main" className="flex min-h-0 flex-1 flex-col">{children}</main>
      {!compact && <LegalLinks />}
    </div>
  );
}
