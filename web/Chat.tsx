import { useEffect, useRef, useState, type FormEvent } from "react";
import { Avatar, Layout, safeFetch } from "./ui.tsx";
import { useChat, type Msg } from "./useChat.ts";
import { addChat, badges, touchVisit, type Stats } from "./stats.ts";
import { useLang, useT } from "./i18n.ts";
import { DAILY_QUESTIONS, DAILY_TOPIC, DEFAULT_NAME, VIBES, dailyIndex, MOODS, POLICY_VERSION, REACTIONS, REPORT_REASONS, type ClientEvent, type Evidence, type Prefs } from "../shared/protocol.ts";

const COUNTRIES = ["AR","AU","BD","BR","CA","CN","DE","EG","ES","FR","GB","ID","IN","IT","JP","KR","MX","MY","NG","NL","PH","PK","PL","RU","SA","SG","TH","TR","AE","US","VN","ZA"];
type Me = { nickname: string; avatarSeed: string };

function loadPrefs(): Prefs {
  const base: Prefs = { language: "en", partnerLanguage: "", country: "", partnerCountry: "", topics: [], similarOnly: false, learning: "", nearby: false, mood: "", timed: false };
  try { return { ...base, ...JSON.parse(localStorage.getItem("sc_prefs") ?? "{}"), learning: "", nickname: undefined, language: "en", partnerLanguage: "", lat: undefined, lon: undefined }; } catch { return base; }
}
async function api(method: string, body?: unknown, all = false) {
  const r = await safeFetch("/api/session" + (all ? "?all=1" : ""), { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(r.data.error);
  return r.data;
}

export function ChatPage() {
  const t = useT();
  const [me, setMe] = useState<Me | null>(null);
  const [saved, setPrefs] = useState(loadPrefs);
  const [nick, setNick] = useState(""); // never saved: gone after a refresh
  const prefs = { ...saved, nickname: nick };
  const [topics, setTopics] = useState<string[]>([]);
  const [info, setInfo] = useState<{ online: number; helpLines?: string[]; night?: { active: boolean; name: string; emoji: string; topic: string; startsAt: number } | null }>();
  const [suspended, setSuspended] = useState(false);
  const [stats, setStats] = useState(touchVisit);
  const chat = useChat(!!me, () => { setMe(null); api("GET").then((d) => setSuspended(d.suspended)).catch(() => {}); });
  const peerKey = chat.status === "chatting" ? chat.peer?.avatarSeed : undefined;
  useEffect(() => { if (peerKey) setStats(addChat()); }, [peerKey]);

  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then((d) => { setTopics(d.topics); setInfo(d); }).catch(() => {});
    api("GET").then((d) => { if (d.session) setMe(d.session); setSuspended(d.suspended); }).catch(() => {});
  }, []);
  function update(change: Partial<Prefs>) {
    const next = { ...saved, ...change };
    setPrefs(next);
    try { localStorage.setItem("sc_prefs", JSON.stringify(next)); } catch {}
  }
  const inLobby = !me || chat.status === "idle";
  return (
    <Layout online={chat.online ?? info?.online} compact={!inLobby && !suspended}>
      {chat.invite && <div className="card mb-3 flex flex-wrap items-center gap-2 text-sm" role="alert">
        <span className="flex-1">{chat.invite.name} {t("invites you to chat")}</span>
        <button className="btn-primary !px-3 !py-1" onClick={() => { chat.send({ type: "friend_reply", code: chat.invite!.code, accept: true, prefs }); chat.clearInvite(); }}>{t("Accept")}</button>
        <button className="btn-ghost !px-3 !py-1" onClick={() => { chat.send({ type: "friend_reply", code: chat.invite!.code, accept: false }); chat.clearInvite(); }}>{t("Decline")}</button></div>}
      {suspended || chat.notice === "Your session has been suspended." ? <Appeal /> : inLobby ? (
        <Lobby stats={stats} night={info?.night ?? null} me={me} prefs={prefs} update={update} topics={topics}
          ready={!me || chat.connected} notice={chat.notice}
          onStart={chat.find}
          nick={nick} setNick={setNick}
          onCreate={async (adult) => setMe((await api("POST", { adult, policy: POLICY_VERSION })).session)}
          onDelete={async (all) => { await api("DELETE", undefined, all); try { if (all) localStorage.removeItem("sc_prefs"); } catch {} location.reload(); }}
          chat={chat} />
      ) : (
        <Room chat={chat} prefs={prefs} update={update} me={me} helpLines={info?.helpLines ?? []} />
      )}
    </Layout>
  );
}

function Appeal() {
  const t = useT();
  const [message, setMessage] = useState("");
  const [result, setResult] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const r = await safeFetch("/api/appeal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message }) });
    setResult(r.ok ? "Appeal sent. A moderator will review it." : r.data.error);
  }
  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-md space-y-3 px-4 py-12">
      <h1 className="text-xl font-bold">{t("Your session has been suspended.")}</h1>
      <p className="text-muted">{t("Think this was a mistake? Tell us why.")}</p>
      <textarea className="field" rows={5} required maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} aria-label={t("Think this was a mistake? Tell us why.")} />
      {result && <p role="status">{t(result)}</p>}
      <button className="btn-primary">{t("Send appeal")}</button>
    </form>
  );
}

function Lobby({ stats, night, me, prefs, update, topics, ready, notice, onStart, onCreate, onDelete, chat, nick, setNick }: {
  stats: Stats; night: { active: boolean; name: string; emoji: string; topic: string; startsAt: number } | null; me: Me | null; prefs: Prefs; update: (c: Partial<Prefs>) => void; topics: string[]; ready: boolean; notice: string;
  onStart: (prefs: Prefs) => void; nick: string; setNick: (n: string) => void; onCreate: (adult: boolean) => Promise<void>; onDelete: (all: boolean) => void; chat: ReturnType<typeof useChat>;
}) {
  const [adult, setAdult] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState(false);
  const t = useT();
  const region = new Intl.DisplayNames([useLang()], { type: "region" });
  // If the session was just created, start searching as soon as the socket is up.
  useEffect(() => { if (queued && me && ready) { setQueued(false); begin().catch((err) => setError((err as Error).message)); } }, [queued, me, ready]);

  const [joinNight, setJoinNight] = useState(false), [joinDaily, setJoinDaily] = useState(false);
  async function begin() {
    if (joinDaily) return onStart({ ...prefs, topics: [DAILY_TOPIC], similarOnly: true, mood: "", timed: false, nearby: false, partnerCountry: "" });
    if (joinNight && night?.active) return onStart({ ...prefs, topics: [night.topic], similarOnly: true, mood: "", timed: false, nearby: false, partnerCountry: "" });
    if (!prefs.nearby) return onStart(prefs);
    const pos = await new Promise<GeolocationPosition>((ok, no) => navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(ok, no, { timeout: 10000, maximumAge: 600000 }) : no(new Error("no geolocation")))
      .catch(() => { throw new Error("Couldn't get your location. Allow location access or turn off \"near me\"."); });
    onStart({ ...prefs, lat: pos.coords.latitude, lon: pos.coords.longitude });
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      if (me) await begin();
      else { await onCreate(adult); setQueued(true); }
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  }

  const toggle = (topic: string) => update({ topics: prefs.topics.includes(topic) ? prefs.topics.filter((x) => x !== topic) : [...prefs.topics, topic] });
  const countrySelect = (value: string, key: "country" | "partnerCountry", none: string) => (
    <select className="field" value={value} onChange={(e) => update({ [key]: e.target.value })}>
      <option value="">{none}</option>{COUNTRIES.map((c) => <option key={c} value={c}>{region.of(c)}</option>)}
    </select>
  );
  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8">
      <h1 className="text-3xl font-bold">{t("Meet someone new")}</h1>
      <p className="-mt-3 text-muted">{t("Chat with a stranger. Text only, free, no sign-up.")}</p>
      {notice && <p className="card" role="status">{t(notice)}</p>}
      {!me && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" required checked={adult} onChange={(e) => setAdult(e.target.checked)} />
        <span>{t("I am 18 or older, and I accept the")} <a className="underline" href="/terms" target="_blank">{t("Terms of Service")}</a>, <a className="underline" href="/privacy-policy" target="_blank">{t("Privacy Policy")}</a> {t("and")} <a className="underline" href="/community-guidelines" target="_blank">{t("Community Guidelines")}</a>.<br /><span className="text-xs text-muted">{t("A checkbox can't prove your age. Anyone who appears to be under 18 is removed.")}</span></span></label>}
      {error && <p className="text-accent" role="alert">{t(error)}</p>}
      <div role="radiogroup" aria-label={t("Who do you want to meet?")} className="grid grid-cols-2 gap-2">
        {([[false, "🌍 " + t("Anyone, anywhere")], [true, "📍 " + t("People near me")]] as const).map(([v, label]) =>
          <button key={String(v)} type="button" role="radio" aria-checked={prefs.nearby === v} onClick={() => update({ nearby: v })}
            className={"rounded-xl border-2 px-3 py-3 font-medium " + (prefs.nearby === v ? "border-accent bg-card" : "border-line text-muted")}>{label}</button>)}
      </div>
      {prefs.nearby && <p className="text-sm text-muted">{t("Your position is used only to match you, rounded to about 2 km. Nobody ever sees where you are, and it is not stored.")}</p>}
      <button className="btn-primary w-full !py-4 text-lg sm:w-auto sm:!px-10" disabled={busy || !ready} onClick={() => { setJoinNight(false); setJoinDaily(false); }}>{t(ready ? "Start chatting" : "Connecting…")}</button>
      {night?.active
        ? <button className="w-full rounded-xl border-2 border-accent bg-card px-4 py-4 text-left" disabled={busy || !ready} onClick={() => { setJoinNight(true); setJoinDaily(false); }}>
            <span className="block text-lg font-bold">🔥 {t("Tonight on TumTum")}: {night.emoji} {t(night.name)}</span>
            <span className="block text-sm text-muted">{t("Only people who join this theme are matched together. It ends soon.")}</span></button>
        : night && <p className="text-sm text-muted">{night.emoji} {t("Next TumTum Night")}: <b>{t(night.name)}</b>, {new Date(night.startsAt).toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" })}</p>}
      <button type="button" className="w-full rounded-xl border border-line bg-card px-4 py-3 text-left hover:border-brand" disabled={busy || !ready} onClick={() => { setJoinDaily(true); setJoinNight(false); }}>
        <span className="block text-sm text-muted">📅 {t("Today's question")}</span>
        <span className="block font-medium">{t(DAILY_QUESTIONS[dailyIndex()])}</span>
        <span className="block text-sm text-brand">{t("Chat about it with someone who picked it →")}</span></button>
      {(stats.chats > 0 || stats.streak > 1) && <p className="text-sm text-muted" aria-label={t("Your progress on this device")}>
        {stats.streak > 1 && <>🔥 {stats.streak} {t("day streak")} · </>}💬 {stats.chats} {t("chats")}
        {badges(stats).map((b) => <span key={b} className="ml-2 inline-block rounded-full border border-line bg-card px-2 py-0.5 text-xs text-ink">{t(b)}</span>)}</p>}
      <details className="card"><summary className="cursor-pointer font-medium">{t("Options")} <span className="text-sm font-normal text-muted">· {t("interests, mood, speed chat")}</span></summary>
        <div className="mt-5 space-y-6">
      <div><p className="text-sm font-medium">{t("Your vibe (optional)")}</p><p className="mb-2 text-xs text-muted">{t("Shown to your chat partner as one line. Pick any one.")}</p>
        <div className="flex flex-wrap gap-2">{VIBES.map((v, i) => <button key={v} type="button" aria-pressed={prefs.vibe === i} onClick={() => update({ vibe: prefs.vibe === i ? undefined : i })}
          className={"rounded-full border px-3 py-1 text-sm " + (prefs.vibe === i ? "border-accent bg-card font-medium" : "border-line text-muted")}>{t(v)}</button>)}</div></div>
      <label className="block text-sm font-medium">{t("Pseudonym (optional)")}
        <input className="field mt-1" maxLength={24} value={nick} onChange={(e) => setNick(e.target.value)} placeholder={DEFAULT_NAME} autoComplete="off" />
        <span className="mt-1 block text-xs font-normal text-muted">{t("Others see this name. It is not saved: after you refresh the page it goes back to")} {DEFAULT_NAME}.</span>
      </label>
      <fieldset><legend className="mb-2 text-sm font-medium">{t("Interests")}</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!prefs.topics.length} onClick={() => update({ topics: [], similarOnly: false })}
            className={!prefs.topics.length ? "btn-primary" : "btn-ghost"}>{t("Surprise Me – Match with Anyone")}</button>
          {topics.map((topic) => <button type="button" key={topic} aria-pressed={prefs.topics.includes(topic)} onClick={() => toggle(topic)}
            className={prefs.topics.includes(topic) ? "btn-primary" : "btn-ghost"}>{t(topic)}</button>)}
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={prefs.similarOnly} disabled={!prefs.topics.length}
          onChange={(e) => update({ similarOnly: e.target.checked })} /> {t("Prefer only people who share an interest")}</label>
      </fieldset>
      <fieldset><legend className="mb-2 text-sm font-medium">{t("What are you here for? (optional)")}</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!prefs.mood} className={!prefs.mood ? "btn-primary" : "btn-ghost"} onClick={() => update({ mood: "" })}>{t("Anything")}</button>
          {MOODS.map((m) => <button type="button" key={m} aria-pressed={prefs.mood === m} className={prefs.mood === m ? "btn-primary" : "btn-ghost"} onClick={() => update({ mood: m })}>{t(MOOD_LABEL[m])}</button>)}
        </div>
      </fieldset>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={prefs.showPlace === true} onChange={(e) => update({ showPlace: e.target.checked })} />
        <span><b>{t("Show my city and country to my chat partner")}</b><br /><span className="text-muted">{t("Only the city and country, guessed from your internet connection (it can be wrong). Nothing else is shown. It is not saved and is deleted when the chat ends.")}</span></span></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={prefs.timed} onChange={(e) => update({ timed: e.target.checked })} />
        <span><b>{t("5-minute speed chat")}</b><br /><span className="text-muted">{t("Only matches with others who choose this. When time is up, you both decide whether to continue.")}</span></span></label>
      <details className="card"><summary className="cursor-pointer font-medium">{t("Country preferences")}</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm">{t("Partner's country")}{countrySelect(prefs.partnerCountry, "partnerCountry", t("Anywhere"))}</label>
          <label className="text-sm">{t("My country (optional, self-declared)")}{countrySelect(prefs.country, "country", t("Don't say"))}</label>
        </div>
        <p className="mt-3 text-xs text-muted">{t("Preferences relax after a short wait so you still find someone when few people are online.")}</p>
      </details>
        </div>
      </details>
      {me && chat.friends.length > 0 && <fieldset className="card"><legend className="px-1 text-sm font-medium">{t("Friends")}</legend>
        <ul className="space-y-2">{chat.friends.map((f) => <li key={f.code} className="flex items-center gap-2 text-sm">
          <span className="flex-1">{f.name} <span className="text-xs text-muted">· {t("added")} {new Date(f.since).toLocaleDateString()} · {f.online ? "● " + t("online") : t("offline")}</span></span>
          <button type="button" className="btn-ghost !px-3 !py-1" disabled={!f.online || !ready} onClick={() => chat.send({ type: "friend_invite", code: f.code, prefs })}>{t("Invite to chat")}</button>
          <button type="button" className="text-xs text-muted underline" onClick={() => confirm(t("Remove this friend?")) && chat.send({ type: "friend_remove", code: f.code })}>{t("Remove")}</button>
        </li>)}</ul>
        <p className="mt-2 text-xs text-muted">{t("Friend codes are stored on this device for 30 days after your last visit, and only while you're friends.")}</p>
      </fieldset>}
      <div className="flex flex-wrap items-center gap-3 pt-2">
        {me && <button type="button" className="text-sm text-muted underline" onClick={() => onDelete(false)}>{t("Delete my session")}</button>}
        {me && <button type="button" className="text-sm text-muted underline" onClick={() => confirm(t("Delete your friends and blocks from this device and server?")) && onDelete(true)}>{t("Delete all my data")}</button>}
      </div>
    </form>
  );
}

const MOOD_LABEL: Record<string, string> = { chat: "Just chat", lonely: "Feeling lonely", advice: "Looking for advice", fun: "Want to have fun" };
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const EMOJIS = ["😀","😃","😄","😁","😆","😅","😂","🤣","🙂","😉","😊","😇","🥰","😍","🤩","😘","😋","😜","🤪","😎","🤓","🥳","🤗","🤔","😐","😶","🙄","😏","😴","😢","😭","😤","😡","🥺","😱","😳","🤯","🤝","👋","👍","👎","👏","🙌","🙏","💪","✌️","🤞","👌","❤️","🧡","💛","💚","💙","💜","🖤","💔","🔥","✨","🎉","🎶","☕","🍕","🍔","🌧️","☀️","🌙","⭐","🎮","⚽","📚","💻","✈️","🌍","🐶","🐱","😺","💬","💡","❓","✅"];

function Bubble({ m, onCorrect, preferOriginal, onReact }: { m: Msg; onCorrect?: (m: Msg) => void; preferOriginal?: boolean; onReact?: (m: Msg, emoji: string) => void }) {
  const t = useT();
  const text = m.text;
  if (m.system) return (
    <li dir="auto" className={`mx-auto max-w-[90%] rounded-2xl border px-4 py-2 text-center text-sm ${m.system === "warning" ? "border-accent" : "border-brand"}`}>
      {!/^[🎯🎭]/u.test(m.text) && <span aria-hidden>{m.system === "warning" ? "⚠️" : m.system === "game" ? "🎮" : "💡"} </span>}{t(m.text)}
    </li>
  );
  return (
    <li className={`flex flex-col ${m.mine ? "items-end" : "items-start"}`}>
      <p dir="auto" className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 ${m.mine ? "rounded-br-sm bg-brand text-white dark:text-bg" : "rounded-bl-sm border border-line bg-card"} ${m.pending ? "opacity-60" : ""}`}>{text}</p>
      {!!m.reactions?.length && <p className="mt-0.5 text-sm" aria-label={t("Reactions")}>{m.reactions.join(" ")}</p>}
      {m.correction && <p dir="auto" className="mt-1 max-w-[85%] rounded-xl border border-emerald-500 px-3 py-1 text-sm">✏️ {m.correction}</p>}
      <span className="mt-0.5 flex gap-2 text-xs text-muted">
        {onReact && !m.mine && REACTIONS.map((r) => <button key={r} className="cursor-pointer opacity-60 hover:opacity-100" aria-label={r} onClick={() => onReact(m, r)}>{r}</button>)}
        {onCorrect && !m.mine && <button className="cursor-pointer underline" onClick={() => onCorrect(m)}>✏️ {t("Correct")}</button>}
        <time>{time(m.at)}</time>
        {m.failed && <span className="text-accent">{t("Not sent:")} {t(m.failed)}</span>}
      </span>
    </li>
  );
}

function Room({ chat, prefs, update, me, helpLines }: { chat: ReturnType<typeof useChat>; prefs: Prefs; update: (c: Partial<Prefs>) => void; me: Me; helpLines: string[] }) {
  const [text, setText] = useState("");
  const [reporting, setReporting] = useState(false);
  const [help, setHelp] = useState(false);
  const [games, setGames] = useState(false);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const end = chat.timeUp ?? chat.endsAt;
    if (!end) return setLeft(0);
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick(); const i = setInterval(tick, 500); return () => clearInterval(i);
  }, [chat.timeUp, chat.endsAt]);
  const t = useT();
  const bottom = useRef<HTMLDivElement>(null);
  const [picker, setPicker] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const pickerBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!picker) return;
    const down = (e: MouseEvent) => { if (!pickerBox.current?.contains(e.target as Node)) setPicker(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setPicker(false); };
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [picker]);
  function addEmoji(emoji: string) {
    const el = ta.current; const a = el?.selectionStart ?? text.length; const b = el?.selectionEnd ?? text.length;
    const next = text.slice(0, a) + emoji + text.slice(b);
    if (next.length > 1000) return;
    type(next);
    setTimeout(() => { el?.focus(); el?.setSelectionRange(a + emoji.length, a + emoji.length); }, 0);
  }
  const typingSince = useRef(0);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const active = chat.status === "chatting";
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [chat.messages, chat.typing]);

  function type(value: string) {
    setText(value);
    if (Date.now() - typingSince.current > 2000) { typingSince.current = Date.now(); chat.send({ type: "typing", active: true }); }
    clearTimeout(idle.current);
    idle.current = setTimeout(() => { typingSince.current = 0; chat.send({ type: "typing", active: false }); }, 2500);
  }
  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!text.trim() || !active || !chat.say(text.trim())) return;
    setText(""); clearTimeout(idle.current); typingSince.current = 0;
  }
  const searching = chat.status === "searching";
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    if (!searching) { setWaited(0); return; }
    const t0 = Date.now();
    const id = setInterval(() => setWaited(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [searching]);
  const narrowed = prefs.topics.length > 0 || !!prefs.mood || prefs.timed || prefs.nearby || !!prefs.partnerCountry;
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-3 py-2 sm:py-3">
      <div className="card flex flex-wrap items-center gap-2 !p-2 sm:gap-3 sm:!p-3">
        {chat.peer && !searching ? <Avatar seed={chat.peer.avatarSeed} /> : <span className="h-10 w-10 rounded-full bg-line" />}
        <div className="min-w-0 flex-1 basis-32">
          <p className="truncate font-semibold">{searching ? t("Finding someone…") : chat.peer?.nickname ?? t("Stranger")}</p>
          <p className="truncate text-xs text-muted" role="status">
            {t(!chat.connected ? "Reconnecting…" : chat.peerAway ? "Stranger is reconnecting…" : active ? "Connected" : searching ? "In the queue" : "Chat ended")}
            {active && chat.peer && ` · ${chat.shared.map(t).join(", ") || t("General")}`}
            {(active || chat.status === "ended") && chat.peer?.vibe !== undefined && VIBES[chat.peer.vibe] && ` · ${VIBES[chat.peer.vibe]}`}
            {(active || chat.status === "ended") && chat.peer?.place && ` · 📍 ${chat.peer.place}`}
            {active && chat.peer?.mood && ` · ${t(MOOD_LABEL[chat.peer.mood] ?? "")}`}
            {active && left > 0 && !chat.timeUp && ` · ⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
          </p>
        </div>
        {(active || (chat.status === "ended" && chat.peer)) && <div className="ml-auto flex shrink-0 gap-1.5 sm:gap-2">
          {active && <button className="btn-ghost !px-3 !py-1.5" title={t("Add friend")} onClick={() => chat.send({ type: "friend_add" })}>🤝</button>}
          {active && <button className="btn-ghost !px-3 !py-1.5" title={t("Games")} aria-expanded={games} onClick={() => setGames(!games)}>🎮</button>}
          <button className="btn-ghost !px-3 !py-1.5" title={t("Help")} aria-expanded={help} onClick={() => setHelp(!help)}>🆘</button>
          <button className="btn-ghost !px-3 !py-1.5" title={t("Report")} aria-label={t("Report")} onClick={() => setReporting(true)}>🚩<span className="hidden sm:inline"> {t("Report")}</span></button>
          <button className="btn-ghost !px-3 !py-1.5" title={t("Block")} aria-label={t("Block")} onClick={() => confirm(t("Block this person?")) && chat.send({ type: "block" })}>⛔<span className="hidden sm:inline"> {t("Block")}</span></button>
        </div>}
      </div>

      {help && <div className="card mt-2 space-y-2 text-sm" role="region" aria-label={t("Help")}>
        <p>{t("You can leave at any time with End Chat, Skip, or by closing the tab. Report or block anyone who makes you uncomfortable.")}</p>
        {helpLines.map((l) => <p key={l} className="text-muted">{l}</p>)}
        <p><a className="underline" href="/community-guidelines" target="_blank">{t("Community Guidelines")}</a> · <a className="underline" href="/age-safety" target="_blank">{t("Age & Safety")}</a></p>
      </div>}
      {games && active && <div className="card mt-2 flex flex-wrap gap-2 text-sm"><span className="self-center">{t("Play together:")}</span>
        <button className="btn-ghost !px-3 !py-1" onClick={() => { chat.send({ type: "play_start", kind: "ttt" }); setGames(false); }}>⭕ {t("Tic-tac-toe")}</button>
        <button className="btn-ghost !px-3 !py-1" onClick={() => { chat.send({ type: "play_start", kind: "rps" }); setGames(false); }}>✊ {t("Rock paper scissors")}</button>
        <button className="btn-ghost !px-3 !py-1" onClick={() => { chat.send({ type: "play_start", kind: "guess" }); setGames(false); }}>🔢 {t("Guess the number")}</button>
        <span className="mt-1 w-full self-center text-muted">{t("Conversation prompts for both of you:")}</span>
        {([["truth_lie", "Two truths, one lie"], ["this_or_that", "This or that"], ["story", "Story chain"]] as const).map(([k, l]) =>
          <button key={k} className="btn-ghost !px-3 !py-1" onClick={() => { chat.send({ type: "game", kind: k }); setGames(false); }}>{t(l)}</button>)}</div>}
      {chat.friendAsk && active && <div className="card mt-2 flex flex-wrap items-center gap-2 text-sm" role="alert">
        <span className="flex-1">🤝 {chat.friendAsk} {t("wants to add you as a friend")}</span>
        <button className="btn-primary !px-3 !py-1" onClick={() => { chat.send({ type: "friend_add" }); chat.clearFriendAsk(); }}>{t("Add friend")}</button>
        <button className="btn-ghost !px-3 !py-1" onClick={() => chat.clearFriendAsk()}>{t("Not now")}</button></div>}
      {active && chat.reveal === "asked" && <div className="card mt-2 flex flex-wrap items-center gap-2 text-sm" role="alert">
        <span className="flex-1">🎭 {t("They want to swap countries and interests with you. Both of you must agree. Only what you chose in your own options is shared.")}</span>
        <button className="btn-primary !px-3 !py-1" onClick={() => chat.send({ type: "reveal_reply", accept: true })}>{t("Yes, reveal")}</button>
        <button className="btn-ghost !px-3 !py-1" onClick={() => chat.send({ type: "reveal_reply", accept: false })}>{t("No thanks")}</button></div>}
      {active && chat.reveal === "declined" && <p className="mt-2 text-center text-sm text-muted">{t("They chose not to reveal. That's okay.")}</p>}
      {active && chat.reveal === "pending" && <p className="mt-2 text-center text-sm text-muted">{t("Waiting for them to agree…")}</p>}
      {active && (chat.reveal === "none" || chat.reveal === "declined") && chat.messages.filter((m) => !m.system).length >= 10 &&
        <button type="button" className="btn-ghost mt-2 w-full !py-1 text-sm" onClick={() => chat.send({ type: "reveal_ask" })}>🎭 {t("Mystery reveal: swap country and interests (both must agree)")}</button>}
      {chat.status === "ended" && <button type="button" className="btn-primary mt-2 w-full !py-3 text-base" disabled={!chat.connected || searching} onClick={() => chat.find(prefs)}>{t("Next stranger")} →</button>}
      {chat.status === "ended" && chat.messages.some((m) => !m.system) && <button type="button" className="btn-ghost mt-2 w-full text-sm" onClick={() => {
        const lines = chat.messages.filter((m) => !m.system).map((m) => `[${new Date(m.at).toLocaleTimeString()}] ${m.mine ? "Me" : chat.peer?.nickname ?? DEFAULT_NAME}: ${m.text}`).join("\n");
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines], { type: "text/plain" })); a.download = "tumtum-chat.txt"; a.click(); URL.revokeObjectURL(a.href);
      }}>💾 {t("Save this chat on my device")}</button>}
      {chat.play && <PlayBoard state={chat.play} send={chat.send} />}
      {chat.timeUp && active && <div className="card mt-2 flex flex-wrap items-center gap-2 text-sm" role="alert">
        <span className="flex-1">{t("Time is up. Keep chatting? It continues only if you both agree.")} ({left}s)</span>
        <button className="btn-primary !px-3 !py-1" onClick={() => chat.send({ type: "extend" })}>{t("Keep chatting")}</button>
        <button className="btn-ghost !px-3 !py-1" onClick={() => chat.leave()}>{t("End Chat")}</button></div>}
      {reporting && <Report messages={chat.messages} onCancel={() => setReporting(false)} onSend={(r) => { chat.send({ type: "report", ...r }); setReporting(false); }} />}

      <div className="flex-1 overflow-y-auto py-4">
        {searching && <div className="mt-16 flex flex-col items-center gap-4 text-muted">
          <div className="flex gap-2">{[0, 1, 2].map((i) => <span key={i} className="h-3 w-3 animate-bounce rounded-full bg-brand motion-reduce:animate-none" style={{ animationDelay: `${i * 150}ms` }} />)}</div>
          <p>{t("Looking for a stranger. Keep this tab open.")}</p>
          {waited >= 15 && <div className="card max-w-sm text-center text-sm">
            <p>{t("Taking a while. There may not be many people online right now. We will connect you the moment someone arrives.")}</p>
            {narrowed && <button type="button" className="btn-primary mt-3" onClick={() => chat.find({ ...prefs, topics: [], similarOnly: false, mood: "", timed: false, nearby: false, partnerCountry: "" })}>{t("Match me with anyone")}</button>}
          </div>}</div>}
        {active && !chat.messages.length && <p className="mt-16 text-center text-muted">{t("You're connected. Say hello 👋")}<br /><span className="text-sm">{t("Not sure what to say? Try a game 🎮 or a mission 🎯.")}</span></p>}
        <ul className="space-y-3" aria-live="polite">{chat.messages.map((m) => <Bubble key={m.id} m={m} preferOriginal={!!prefs.learning} onReact={active ? (msg, emoji) => chat.send({ type: "react", messageId: msg.id, emoji }) : undefined} onCorrect={active && prefs.learning ? (msg) => {
          const fixed = prompt(t("Correct this sentence:"), msg.text)?.trim();
          if (fixed && fixed !== msg.text) chat.send({ type: "correction", messageId: msg.id, text: fixed });
        } : undefined} />)}</ul>
        {chat.typing && <p className="mt-2 text-sm italic text-muted">{chat.peer?.nickname ?? DEFAULT_NAME} {t("is typing…")}</p>}
        {chat.notice && <p className="mx-auto mt-4 w-fit rounded-full border border-line bg-card px-4 py-2 text-center text-sm" role="status">{t(chat.notice)}</p>}
        <div ref={bottom} />
      </div>

      <form onSubmit={submit} className="relative flex gap-2">
        <div ref={pickerBox} className="contents">
          <button type="button" className="btn-ghost !px-2.5 sm:!px-3" disabled={!active} title={t("Emoji")} aria-label={t("Emoji")} aria-expanded={picker} onClick={() => setPicker((v) => !v)}>😊</button>
          {picker && active && <div role="dialog" aria-label={t("Emoji")} className="card absolute bottom-full left-0 z-20 mb-2 grid max-h-60 w-72 max-w-full grid-cols-8 gap-1 overflow-y-auto p-2">
            {EMOJIS.map((em) => <button type="button" key={em} className="rounded p-1 text-2xl leading-none hover:bg-line" onClick={() => addEmoji(em)} aria-label={em}>{em}</button>)}
          </div>}
        </div>
        <button type="button" className="btn-ghost !px-2.5 sm:!px-3" disabled={!active} title={t("Mission")} aria-label={t("Mission")} onClick={() => chat.send({ type: "mission" })}>🎯</button>
        <textarea ref={ta} className="field resize-none" rows={1} maxLength={1000} value={text} disabled={!active} aria-label={t("Message")}
          placeholder={active ? t("Message…") : ""} onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }} />
        <button className="btn-primary" disabled={!active || !text.trim()}>{t("Send")}</button>
      </form>
      <div className="mt-2 flex gap-2">
        <button className="btn-ghost flex-1" disabled={!chat.connected || searching} onClick={() => chat.find(prefs)}>{t(active ? "Skip" : "Next Stranger")}</button>
        {chat.status === "ended"
          ? <button className="btn-ghost flex-1" onClick={() => location.reload()}>{t("Change preferences")}</button>
          : <button className="btn-ghost flex-1 !text-accent" onClick={() => chat.leave()}>{t(searching ? "Cancel" : "End Chat")}</button>}
      </div>
    </div>
  );
}

function Report({ messages, onCancel, onSend }: { messages: Msg[]; onCancel: () => void;
  onSend: (r: { reason: (typeof REPORT_REASONS)[number]; details: string; consent: boolean; evidence?: Evidence[] }) => void }) {
  const [reason, setReason] = useState<(typeof REPORT_REASONS)[number]>("harassment");
  const [details, setDetails] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [consent, setConsent] = useState(false);
  const t = useT();
  const real = messages.filter((m) => !m.system && !m.failed);
  const share = picked.size > 0 && consent;
  return (
    <form className="card mt-2 space-y-2" onSubmit={(e) => {
      e.preventDefault();
      onSend({ reason, details, consent: share, evidence: share ? real.filter((m) => picked.has(m.id)).map((m) => ({ from: m.mine ? "reporter" : "reported", text: m.text, at: m.at })) : undefined });
    }}>
      <label className="text-sm">{t("Reason")}
        <select className="field" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
          {REPORT_REASONS.map((r) => <option key={r} value={r}>{t(r)}</option>)}
        </select></label>
      <textarea className="field" maxLength={500} placeholder={t("Details (optional)")} aria-label={t("Details (optional)")} value={details} onChange={(e) => setDetails(e.target.value)} />
      {real.length > 0 && <fieldset className="text-sm"><legend className="font-medium">{t("Messages to include (optional, none selected by default)")}</legend>
        <ul className="max-h-32 space-y-1 overflow-y-auto">{real.slice(-20).map((m) => <li key={m.id}><label className="flex gap-2">
          <input type="checkbox" checked={picked.has(m.id)} onChange={(e) => setPicked((p) => { const n = new Set(p); e.target.checked ? n.add(m.id) : n.delete(m.id); return n; })} />
          <span dir="auto" className="truncate"><b>{m.mine ? t("You") : t("Stranger")}:</b> {m.text}</span></label></li>)}</ul>
        {picked.size > 0 && <label className="mt-2 flex gap-2"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{t("I agree to send the selected messages to the moderators. They are kept for up to 30 days and used only to review this report. Without this, no message text is sent.")}</span></label>}
      </fieldset>}
      <div className="flex gap-2"><button className="btn-primary">{t("Send report and leave")}</button><button type="button" className="btn-ghost" onClick={onCancel}>{t("Cancel")}</button></div>
    </form>
  );
}

const RPS: [string, string][] = [["rock", "✊"], ["paper", "✋"], ["scissors", "✌️"]];
function PlayBoard({ state, send }: { state: NonNullable<ReturnType<typeof useChat>["play"]>; send: (e: ClientEvent) => void }) {
  const t = useT();
  const done = !!state.outcome;
  const result = state.outcome === "win" ? "🎉 " + t("You won!") : state.outcome === "lose" ? t("They won this time.") : state.outcome === "draw" ? t("It's a draw.") : "";
  return (
    <div className="card mt-2 text-center text-sm" role="region" aria-label={t("Game")}>
      {state.kind === "ttt" ? <>
        <p className="mb-2">{t("Tic-tac-toe")} · {t("You are")} <b>{state.mark}</b> · {done ? result : state.myTurn ? t("Your turn") : t("Their turn")}</p>
        <div className="mx-auto grid w-48 grid-cols-3 gap-1">{state.board.map((c, i) =>
          <button key={i} aria-label={`${i + 1} ${c}`} disabled={!!c || !state.myTurn || done} onClick={() => send({ type: "play_move", move: i })}
            className="h-14 rounded-lg border border-line bg-card text-2xl font-bold disabled:cursor-default">{c}</button>)}</div>
      </> : state.kind === "guess" ? <>
        <p className="mb-2">{t("Guess the number")} (1–50) · {done ? result : state.myTurn ? t("Your turn") : t("Their turn")}</p>
        <ul className="mb-2 max-h-24 overflow-y-auto text-xs text-muted">{state.history.map((h, i) => <li key={i}>{h.who === "me" ? t("You") : t("Stranger")}: {h.n} → {t(h.hint === "correct" ? "correct!" : h.hint === "higher" ? "higher" : "lower")}</li>)}</ul>
        {done && <p className="mb-1">{t("The number was")} <b>{state.secret}</b></p>}
        {!done && <GuessInput disabled={!state.myTurn} onGuess={(n) => send({ type: "play_move", move: n })} />}
      </> : <>
        <p className="mb-2">{t("Rock paper scissors")} · {done ? result : state.picked ? (state.theirPicked ? "" : t("Waiting for them…")) : t("Pick one")}</p>
        {done ? <p className="text-3xl">{RPS.find((r) => r[0] === state.mine)?.[1]} vs {RPS.find((r) => r[0] === state.theirs)?.[1]}</p>
          : <div className="flex justify-center gap-2">{RPS.map(([k, e]) => <button key={k} aria-label={k} disabled={state.picked} onClick={() => send({ type: "play_move", move: k })} className="btn-ghost !px-4 !py-2 text-2xl">{e}</button>)}</div>}
      </>}
      <div className="mt-3 flex justify-center gap-2">
        {done && <button className="btn-primary !px-3 !py-1" onClick={() => send({ type: "play_start", kind: state.kind })}>{t("Play again")}</button>}
        <button className="btn-ghost !px-3 !py-1" onClick={() => send({ type: "play_stop" })}>{t("Close game")}</button>
      </div>
    </div>
  );
}

function GuessInput({ disabled, onGuess }: { disabled: boolean; onGuess: (n: number) => void }) {
  const [v, setV] = useState("");
  const t = useT();
  return <form className="flex justify-center gap-2" onSubmit={(e) => { e.preventDefault(); const n = Number(v); if (n >= 1 && n <= 50) { onGuess(n); setV(""); } }}>
    <input type="number" min={1} max={50} aria-label={t("Your guess")} className="field !w-24" value={v} disabled={disabled} onChange={(e) => setV(e.target.value)} />
    <button className="btn-primary !px-3 !py-1" disabled={disabled}>{t("Guess")}</button></form>;
}
