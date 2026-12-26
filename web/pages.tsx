import { useState, type FormEvent } from "react";
import { Layout } from "./ui.tsx";
import { LEGAL } from "./legal.ts";
import { SITE } from "./site.ts";
import { POLICY_VERSION } from "../shared/protocol.ts";
import { useT } from "./i18n.ts";
import { DEFAULT_TOPICS } from "../shared/protocol.ts";

const STEPS = [
  ["Pick what to talk about", "Choose a few interests, or let us surprise you. No account or email needed."],
  ["Get matched", "We pair you with someone who is online now, favouring shared interests and your country preferences."],
  ["Talk, skip or leave", "Chat for as long as you like. Move to the next stranger or end the chat at any time."],
];
const FAQ = [
  ["Is TumTum a business?", "No. It is made just for fun: free, with no ads, no payments and no selling of data. We do not store your chat messages or build a profile of you. A small amount of temporary technical data is kept only to keep people safe; the Privacy Policy explains it."],
  ["What is TumTum Night?", "A themed hour (by default 9 PM Bangladesh time, 2 hours) when you can join that day's theme. Only people who join the theme are matched together. Nothing is stored."],
  ["What are missions, kind words and mystery reveal?", "A mission is a small challenge you do together in chat. After a chat you can send one preset kind word anonymously. After about 10 messages either of you can ask for a mystery reveal; it swaps only the country and interests you chose, and only if both agree."],
  ["Do I need an account?", "No. You get a temporary avatar that expires after 24 hours. You appear as Tum Tum Tedao, or as a pseudonym you type that is forgotten when you refresh."],
  ["Who can use it?", "Adults aged 18 and over only."],
  ["Are chats saved?", "Messages are passed to your partner and not stored in our database, and no copy is kept for later. A report only includes messages if the reporter picks them and confirms."],
  ["Is it really anonymous?", "Strangers never see your IP address or account details. The service still processes your IP address to prevent abuse, and anything you type about yourself is visible to your partner."],
];
const H2 = ({ children }: { children: string }) => <h2 className="mb-6 text-2xl font-bold tracking-tight">{children}</h2>;

export function Home() {
  const t = useT();
  return (
    <Layout>
      <section className="bg-gradient-to-b from-brand/10 to-transparent px-4 py-20 text-center sm:py-28">
        <img src="/assets/tumtum-logo.png" alt="TumTum" width={480} height={320} className="mx-auto mb-6 w-full max-w-sm rounded-3xl shadow-lg" />
        <h1 className="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight sm:text-6xl">{t("Meet Someone New.")} <span className="text-brand">{t("Start a Conversation.")}</span></h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-muted">{t("Connect with strangers around the world. Discover new perspectives, cultures, and conversations — anonymously.")}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href="/chat" className="btn-primary !px-8 !py-3 !text-base">{t("Start Chatting")}</a>
          <a href="#how" className="btn-ghost !px-8 !py-3 !text-base">{t("How It Works")}</a>
        </div>
        <p className="mt-4 text-sm text-muted">{t("Text only · 18+ · No sign-up")}</p>
      </section>
      <div className="mx-auto w-full max-w-5xl space-y-20 px-4 py-16">
        <section id="how"><H2>{t("How It Works")}</H2>
          <ol className="grid gap-4 sm:grid-cols-3">{STEPS.map(([title, d], i) => (
            <li key={title} className="card"><span className="text-3xl font-black text-accent">{i + 1}</span><h3 className="mt-2 font-semibold">{t(title)}</h3><p className="mt-1 text-sm text-muted">{t(d)}</p></li>
          ))}</ol>
        </section>
        <section><H2>{t("Discover Conversation Topics")}</H2>
          <ul className="flex flex-wrap gap-2">{DEFAULT_TOPICS.map((topic) => <li key={topic} className="rounded-full border border-line bg-card px-4 py-2 text-sm">{t(topic)}</li>)}</ul>
        </section>
        <section><H2>{t("Privacy & Safety")}</H2>
          <p className="max-w-2xl text-muted">{t("Report or block anyone in one tap. Links and contact details are filtered, flooding is rate limited, and moderators can suspend abusive sessions.")} <a href="/community-guidelines" className="text-brand underline">{t("Read the community guidelines")}</a></p>
        </section>
        <section><H2>{t("Frequently Asked Questions")}</H2>
          <div className="space-y-3">{FAQ.map(([q, a]) => <details key={q} className="card"><summary className="cursor-pointer font-semibold">{t(q)}</summary><p className="mt-2 text-muted">{t(a)}</p></details>)}</div>
        </section>
      </div>
    </Layout>
  );
}

const fill = (x: string) => x.replaceAll("{{OPERATOR}}", SITE.operator).replaceAll("{{COUNTRY}}", SITE.country).replaceAll("{{EMAIL}}", SITE.email)
  .replaceAll("{{PRIVACY_EMAIL}}", SITE.privacyEmail).replaceAll("{{VERSION}}", POLICY_VERSION);

function RequestForm() {
  const [kind, setKind] = useState("access"), [message, setMessage] = useState(""), [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sent" | string>("idle");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/privacy-request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, message, email }) });
    setState(r.ok ? "sent" : (await r.json().catch(() => ({}))).error ?? "Something went wrong.");
  }
  if (state === "sent") return <p role="status" className="card">Thank you. Your request was received.</p>;
  return (
    <form onSubmit={submit} className="card mt-6 space-y-3">
      <h2 className="font-semibold">Privacy request</h2>
      <select aria-label="Request type" className="w-full rounded-lg border border-line bg-card p-2" value={kind} onChange={(e) => setKind(e.target.value)}>
        <option value="access">Access to my data</option><option value="deletion">Deletion of my data</option><option value="other">Other privacy question</option>
      </select>
      <textarea required maxLength={2000} aria-label="Message" placeholder="Describe your request. We hold almost nothing that identifies you, so include when you chatted if you can." className="h-28 w-full rounded-lg border border-line bg-card p-2" value={message} onChange={(e) => setMessage(e.target.value)} />
      <input type="email" aria-label="Email (optional)" placeholder="Email for a reply (optional; removed when the request is closed)" className="w-full rounded-lg border border-line bg-card p-2" value={email} onChange={(e) => setEmail(e.target.value)} />
      {state !== "idle" && <p role="alert" className="text-red-600">{state}</p>}
      <button className="btn-primary">Send request</button>
    </form>
  );
}

export function Doc({ name }: { name: string }) {
  const doc = LEGAL[name];
  return (
    <Layout>
      <article className="mx-auto w-full max-w-2xl px-4 py-12">
        <h1 className="mb-8 text-3xl font-bold">{doc.title}</h1>
        {doc.sections.map(([h, paras]) => <section key={h} className="mb-6"><h2 className="font-semibold">{h}</h2>{paras.map((p, i) => <p key={i} className="mt-2 text-muted">{fill(p)}</p>)}</section>)}
        {name === "contact" && <RequestForm />}
        <a href="/chat" className="btn-primary mt-6 inline-block">Start Chatting</a>
      </article>
    </Layout>
  );
}
