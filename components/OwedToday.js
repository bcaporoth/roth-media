"use client";

// Today → "Owed to clients" (its own file since 2026-12-04 so each row can be
// ticked off). Brandon, pointing at this card: "way I can mark these as
// complete." One tap on "Mark done" stamps the shoot as delivered (the same
// stamp the Shoots page uses: /api/admin/shoots, action "deliver", which
// "final"; once the finished work is out, the sneak peek is not owed either).
// The row stays for a moment with Undo, so a wrong tap is one tap to fix.
// Nothing is sent to the client.

import { useState } from "react";
import Link from "next/link";

const SHOWN = 4;

async function deliver(id, undo = false) {
  const res = await fetch("/api/admin/shoots", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "deliver", id, which: "final", undo }) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `That did not save (${res.status})`);
  return json;
}

export default function OwedToday({ owed }) {
  const [done, setDone] = useState({}); // shoot id → true once marked done here
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const rows = owed.ok ? owed.rows : [];
  const left = rows.filter((o) => !done[o.id]);
  // Rows marked done here keep their place until the page is opened again.
  const shown = rows.filter((o) => done[o.id]).concat(left.slice(0, SHOWN)).sort((a, b) => rows.indexOf(a) - rows.indexOf(b));
  const more = left.length - Math.min(left.length, SHOWN);

  async function mark(o, undo) {
    if (busy) return;
    setBusy(o.id); setMsg("");
    try {
      await deliver(o.id, undo);
      setDone((d) => { const n = { ...d }; if (undo) delete n[o.id]; else n[o.id] = true; return n; });
    } catch (e) { setMsg(e.message); }
    finally { setBusy(""); }
  }

  return (
    <section className="tcard">
      <header className="tcard-head">
        <span className="kick-sm">Owed to clients{left.length ? ` · ${left.length}` : ""}</span>
        <Link className="tcard-more" href="/portal/admin/plate">My plate →</Link>
      </header>
      {!owed.ok ? (
        <p className="today-empty">Shows up once Shoots is set up.</p>
      ) : rows.length === 0 ? (
        <p className="today-empty">Nothing owed. Every finished shoot is delivered.</p>
      ) : (
        <ul className="tlist">
          {shown.map((o) => (
            <li key={o.id} className={"towed" + (done[o.id] ? " is-done" : "")}>
              <Link className="trow" href={`/portal/admin/shoots?open=${o.id}`}>
                <span className="trow-top"><strong>{o.title}</strong></span>
                <span className="trow-sub">{[o.client, `shot ${o.shot}`].filter(Boolean).join(" · ")}</span>
                <span className="dchips">
                  {done[o.id]
                    ? <span className="dchip is-done">Marked done</span>
                    : o.parts.map((p) => <span key={p.text} className={"dchip" + (p.overdue ? " is-over" : "")}>{p.text}</span>)}
                </span>
              </Link>
              {owed.ready && (
                done[o.id]
                  ? <button type="button" className="towed-btn" onClick={() => mark(o, true)} disabled={busy === o.id} aria-label={`Undo: ${o.title} is not done`}>{busy === o.id ? "Undoing…" : "Undo"}</button>
                  : <button type="button" className="towed-btn towed-go" onClick={() => mark(o, false)} disabled={busy === o.id} aria-label={`Mark ${o.title} done`}>{busy === o.id ? "Saving…" : "Mark done"}</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="cform-error" role="alert">{msg}</p>}
      {owed.ok && more > 0 && (
        <p className="today-note"><Link href="/portal/admin/shoots">{more} more on Shoots →</Link></p>
      )}
      {owed.ok && !owed.ready && rows.length > 0 && (
        <p className="today-hint">Due dates are worked out from each shoot&apos;s date. Run <code>supabase/studio-2.sql</code> once to tick deliveries off.</p>
      )}
    </section>
  );
}
