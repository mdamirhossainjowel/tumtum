import { useEffect, useState } from "react";
import { useT } from "./i18n.ts";

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const FLAG = "tt_installed";

const standalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
/** Adds one to the anonymous install counter, once per browser. Nothing identifying is sent. */
export function reportInstall() {
  try { if (localStorage.getItem(FLAG)) return; localStorage.setItem(FLAG, "1"); } catch { return; }
  fetch("/api/installed", { method: "POST" }).catch(() => {});
}

/** Registers the service worker and counts the first launch from the home screen (covers iPhone, which has no install event). */
export function setupApp() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  window.addEventListener("appinstalled", reportInstall);
  if (standalone()) reportInstall();
}

export function InstallButton({ className = "" }: { className?: string }) {
  const t = useT();
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [ios, setIos] = useState(false);
  const [hint, setHint] = useState(false);
  const [done, setDone] = useState(true); // hidden until we know (keeps server and client markup equal)
  useEffect(() => {
    setDone(standalone());
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    const on = (e: Event) => { e.preventDefault(); setPrompt(e as Prompt); };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, []);
  if (done || (!prompt && !ios)) return null;
  return (
    <span className="relative inline-block">
      <button type="button" className={className || "btn-ghost !px-2.5 !py-1.5 text-sm whitespace-nowrap"} onClick={async () => {
        if (prompt) { await prompt.prompt(); const c = await prompt.userChoice; if (c.outcome === "accepted") reportInstall(); setPrompt(null); }
        else setHint(!hint);
      }} aria-label={t("Install app")} title={t("Install app")}>📲<span className="hidden sm:inline"> {t("Install app")}</span></button>
      {hint && <span role="dialog" className="absolute right-0 z-10 mt-2 w-64 rounded-xl border border-line bg-card p-3 text-left text-sm shadow-lg">
        {t("On iPhone or iPad: tap the Share button, then “Add to Home Screen”.")}</span>}
    </span>
  );
}
