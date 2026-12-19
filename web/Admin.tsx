import { useEffect, useState, type FormEvent } from "react";
import { Logo } from "./ui.tsx";

async function api(path: string, method = "GET", body?: unknown) {
  const r = await fetch(`/api/admin${path}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json();
  if (!r.ok) throw Object.assign(new Error(d.error), { status: r.status });
  return d;
}
const LABELS: Record<string, string> = { totalSessions: "Sessions (unexpired)", activeUsers: "Active users", activeRooms: "Active rooms", queue: "In queue",
  messages: "Messages relayed", appInstalls: "App installs (approx.)", reports: "Reports", openReports: "Open reports", blocks: "Blocks", uptimeSeconds: "Uptime (s)", memoryMb: "Memory (MB)" };

export function Admin() {
  const [data, setData] = useState<any>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState("");
  const [ageOnly, setAgeOnly] = useState(false);

  async function load() {
    try {
      const overview = await api("/overview");
      const mod = overview.role !== "viewer";
      const adm = overview.role === "admin";
      const [appeals, reports, events, settings, audit, stats, privacy, leo, incidents] = await Promise.all([
        mod ? api("/appeals") : [], mod ? api("/reports") : [], mod ? api("/events") : [],
        adm ? api("/settings") : null, adm ? api("/audit") : [], api("/stats"), mod ? api("/privacy-requests") : [],
        adm ? api("/law-enforcement") : [], adm ? api("/incidents") : []]);
      setData({ overview, appeals, reports, events, settings, audit, stats, privacy, leo, incidents }); setSignedOut(false); setError("");
    } catch (e: any) { e.status === 401 ? setSignedOut(true) : setError(e.message); }
  }
  useEffect(() => { load(); }, []);
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); await load(); } catch (e: any) { setError(e.message); } };

  if (signedOut) return (
    <form className="mx-auto mt-24 w-full max-w-sm space-y-3 px-4" onSubmit={async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      await act(() => api("/login", "POST", Object.fromEntries(new FormData(e.target as HTMLFormElement))));
    }}>
      <Logo /><h1 className="text-xl font-bold">Administrator sign in</h1>
      <input className="field" name="username" placeholder="Username" aria-label="Username" required />
      <input className="field" name="password" type="password" placeholder="Password" aria-label="Password" required />
      {error && <p role="alert" className="text-accent">{error}</p>}
      <button className="btn-primary w-full">Sign in</button>
    </form>
  );
  if (!data) return <p className="p-8">{error || "Loading…"}</p>;
  const { overview, appeals, reports, events, settings, audit, stats, privacy, leo, incidents } = data;
  const shown = reports.filter((r: any) => !ageOnly || r.reason === "underage");
  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6">
      <div className="flex items-center gap-3"><Logo /><span className="text-muted">Admin · {overview.role}</span>
        <button className="btn-ghost ml-auto" onClick={load}>Refresh</button>
        <button className="btn-ghost" onClick={() => act(() => api("/logout", "POST", {}))}>Sign out</button></div>
      {error && <p role="alert" className="text-accent">{error}</p>}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">{Object.entries(LABELS).map(([k, label]) => (
        <div key={k} className="card !p-3"><p className="text-2xl font-bold">{overview[k]}</p><p className="text-xs text-muted">{label}</p></div>))}</section>

      <section><h2 className="mb-3 text-lg font-bold">Abuse statistics (counts only)</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {([["Automatic moderation, 7 days", stats.events, "kind"], ["Reports by reason, 30 days", stats.reports, "reason"], ["Appeals", stats.appeals, "status"]] as const).map(([title, rows, key]) => (
            <div key={title} className="card !p-3 text-sm"><p className="mb-1 font-semibold">{title}</p>
              {!rows.length && <p className="text-muted">None</p>}
              {rows.map((r: any) => <p key={r[key]} className="flex justify-between"><span>{r[key]}</span><b>{r.count}</b></p>)}</div>))}
        </div></section>

      {overview.role !== "viewer" && <>
        <section><h2 className="mb-3 text-lg font-bold">Reports</h2>
          <label className="mb-2 flex gap-2 text-sm"><input type="checkbox" checked={ageOnly} onChange={(e) => setAgeOnly(e.target.checked)} /> Suspected under-18 only</label>
          {!shown.length && <p className="text-muted">No reports.</p>}
          <ul className="space-y-3">{shown.map((r: any) => (
            <li key={r.id} className="card">
              <p><b>#{r.id} {r.reason}</b> · {r.status} · <span className="text-muted">{new Date(r.created_at).toLocaleString()}</span></p>
              <p className="text-xs text-muted">Reported session {r.reported_id}</p>
              {r.details && <p className="mt-1">{r.details}</p>}
              {r.evidence && <details><summary className="cursor-pointer text-sm">Attached messages ({r.evidence.length})</summary>
                {r.evidence.map((m: any, i: number) => <p key={i} dir="auto" className="text-sm"><b>{m.from}:</b> {m.text}</p>)}</details>}
              {r.status === "open" && <div className="mt-2 flex gap-2">
                <button className="btn-primary" onClick={() => act(() => api("/reports", "POST", { id: r.id, action: "suspend" }))}>Suspend</button>
                <button className="btn-ghost" onClick={() => act(() => api("/reports", "POST", { id: r.id, action: "dismiss" }))}>Dismiss</button></div>}
            </li>))}</ul>
        </section>
        <section><h2 className="mb-3 text-lg font-bold">Privacy requests</h2>
          {!privacy.length && <p className="text-muted">No requests.</p>}
          <ul className="space-y-3">{privacy.map((p: any) => (
            <li key={p.id} className="card">
              <p className="text-sm text-muted">#{p.id} · {p.kind} · {p.status} · {new Date(p.created_at).toLocaleString()}{p.contact_email ? ` · ${p.contact_email}` : ""}</p>
              <p dir="auto" className="whitespace-pre-wrap">{p.message}</p>
              {p.status === "open" && <div className="mt-2 flex gap-2">
                <button className="btn-primary" onClick={() => act(() => api("/privacy-requests", "POST", { id: p.id, action: "done" }))}>Mark done (removes email)</button>
                <button className="btn-ghost" onClick={() => act(() => api("/privacy-requests", "POST", { id: p.id, action: "rejected" }))}>Reject</button></div>}
            </li>))}</ul>
        </section>
        <section><h2 className="mb-3 text-lg font-bold">Ban appeals</h2>
          {!appeals.length && <p className="text-muted">No appeals.</p>}
          <ul className="space-y-3">{appeals.map((a: any) => (
            <li key={a.id} className="card">
              <p className="text-sm text-muted">{a.status} · {new Date(a.created_at).toLocaleString()} · session {a.session_id}</p>
              <p dir="auto">{a.message}</p>
              {a.status === "open" && <div className="mt-2 flex gap-2">
                <button className="btn-primary" onClick={() => act(() => api("/appeals", "POST", { id: a.id, action: "accept" }))}>Lift ban</button>
                <button className="btn-ghost" onClick={() => act(() => api("/appeals", "POST", { id: a.id, action: "reject" }))}>Reject</button></div>}
            </li>))}</ul>
        </section>
        <section><h2 className="mb-3 text-lg font-bold">Moderation events</h2>
          {!events.length && <p className="text-muted">No events.</p>}
          <ul className="space-y-2">{events.map((e: any) => (
            <li key={e.session_id + e.kind} className="card flex flex-wrap items-center gap-3 !p-3 text-sm">
              <b>{e.kind}</b> × {e.count}<span className="text-muted">{e.session_id}</span>
              <button className="btn-ghost ml-auto !py-1" onClick={() => confirm("Suspend this session?") && act(() => api("/suspend", "POST", { sessionId: e.session_id }))}>Suspend</button>
            </li>))}</ul>
        </section></>}

      {overview.role === "admin" && <>
        <Records title="Law-enforcement requests" rows={leo} base="/law-enforcement" act={act}
          fields={[["authority", "Authority"], ["reference", "Reference"], ["summary", "Summary"], ["notes", "Notes"]]}
          choices={{ name: "decision", options: ["pending", "disclosed", "refused", "escalated"], update: "decision" }} />
        <Records title="Security incidents" rows={incidents} base="/incidents" act={act}
          fields={[["title", "Title"], ["details", "Details"]]}
          choices={{ name: "severity", options: ["low", "medium", "high", "critical"], update: "status", updateOptions: ["open", "contained", "resolved"] }} />
        <p className="text-xs text-muted">Record only what the process needs. Do not paste personal data or message content into these records.</p></>}
      {settings && <form key={JSON.stringify(settings)} className="space-y-3" onSubmit={(ev) => {
        ev.preventDefault();
        const f = new FormData(ev.currentTarget);
        const body = Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, Array.isArray(v)
          ? String(f.get(k)).split("\n").map((s) => s.trim()).filter(Boolean) : Number(f.get(k))]));
        act(() => api("/settings", "PUT", body));
      }}>
        <h2 className="text-lg font-bold">Settings: rate limits, retention, blocked terms, topics</h2>
        <div className="grid gap-3 sm:grid-cols-2">{Object.entries(settings).map(([k, v]) => (
          <label key={k} className="text-sm">{k}{Array.isArray(v)
            ? <textarea className="field" rows={5} name={k} defaultValue={v.join("\n")} />
            : <input className="field" type="number" min={1} name={k} defaultValue={v as number} />}</label>))}</div>
        <button className="btn-primary">Save settings</button>
      </form>}
      {!!audit.length && <section><h2 className="mb-2 text-lg font-bold">Audit log</h2>
        <ul className="text-sm text-muted">{audit.map((a: any) => <li key={a.id}>{new Date(a.created_at).toLocaleString()} · {a.admin_username} · {a.action} {a.target}</li>)}</ul></section>}
    </main>
  );
}

function Records({ title, rows, base, fields, choices, act }: { title: string; rows: any[]; base: string; fields: [string, string][];
  choices: { name: string; options: string[]; update: string; updateOptions?: string[] }; act: (fn: () => Promise<unknown>) => void }) {
  return (
    <section><h2 className="mb-3 text-lg font-bold">{title}</h2>
      <form className="card mb-3 grid gap-2 sm:grid-cols-2" onSubmit={(e) => {
        e.preventDefault(); const form = e.currentTarget;
        act(async () => { await api(base, "POST", Object.fromEntries(new FormData(form))); form.reset(); });
      }}>
        {fields.map(([k, label]) => <input key={k} className="field" name={k} placeholder={label} aria-label={label} required={k === "title" || k === "authority" || k === "summary"} />)}
        <select className="field" name={choices.name} aria-label={choices.name}>{choices.options.map((o) => <option key={o}>{o}</option>)}</select>
        <button className="btn-primary">Add record</button>
      </form>
      {!rows.length && <p className="text-muted">No records.</p>}
      <ul className="space-y-2">{rows.map((r) => (
        <li key={r.id} className="card !p-3 text-sm">
          <p><b>#{r.id}</b> {r.authority ?? r.title} {r.reference ? `· ${r.reference}` : ""} · <span className="text-muted">{new Date(r.created_at ?? r.received_at).toLocaleString()} · {r.recorded_by}</span></p>
          {(r.summary ?? r.details) && <p dir="auto" className="whitespace-pre-wrap">{r.summary ?? r.details}</p>}
          <select className="field mt-1 !w-auto" value={r[choices.update]} aria-label={choices.update}
            onChange={(e) => act(() => api(`${base}/update`, "POST", { id: r.id, [choices.update]: e.target.value, notes: r.notes }))}>
            {(choices.updateOptions ?? choices.options).map((o) => <option key={o}>{o}</option>)}</select>
        </li>))}</ul>
    </section>
  );
}
