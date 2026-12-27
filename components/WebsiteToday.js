"use client";

// Today → "Website changes" (2026-12-25): what clients asked for with "Request
// a change" on their page. Mark done puts "Done" on the client's page; nothing
// is emailed to them. Hidden when there is nothing open.
import { useState } from "react";
import Link from "next/link";

export default function WebsiteToday({ rows = [] }) {
  const [done, setDone] = useState({});
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  if (!rows.length) return null;
  const left = rows.filter((r) => !done[r.id]).length;

  async function mark(r, undo) {
    if (busy) return;
    setBusy(r.id); setMsg("");
    try {
      const res = await fetch("/api/admin/website-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id, undo }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `That did not save (${res.status})`);
      setDone((d) => { const n = { ...d }; if (undo) delete n[r.id]; else n[r.id] = true; return n; });
    } catch (e) { setMsg(e.message); }
    finally { setBusy(""); }
  }

  return (
    <section className="tcard">
      <header className="tcard-head"><span className="kick-sm">Website changes{left ? ` · ${left}` : ""}</span></header>
      <ul className="tlist">
        {rows.map((r) => (
          <li key={r.id} className={"towed tmusic-row" + (done[r.id] ? " is-done" : "")}>
            <div className="trow">
              <span className="trow-top"><strong>{r.name}</strong><span className="dchip">{r.sent}</span></span>
              <span className="trow-sub tsite-text">{r.text}</span>
              {done[r.id] && <span className="trow-sub">Marked done. They see it on their page.</span>}
            </div>
            <span className="tmusic-acts">
              {r.website && <a className="achip" href={r.website} target="_blank" rel="noopener noreferrer">Open site ↗</a>}
              <Link className="achip" href={`/portal/admin/clients/${r.clientId}#notes`}>Message</Link>
              {done[r.id]
                ? <button type="button" className="towed-btn" onClick={() => mark(r, true)} disabled={busy === r.id}>{busy === r.id ? "Undoing…" : "Undo"}</button>
                : <button type="button" className="towed-btn towed-go" onClick={() => mark(r, false)} disabled={busy === r.id} aria-label={`Mark ${r.name}'s website change done`}>{busy === r.id ? "Saving…" : "Mark done"}</button>}
            </span>
          </li>
        ))}
      </ul>
      {msg && <p className="cform-error" role="alert">{msg}</p>}
    </section>
  );
}
