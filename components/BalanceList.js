"use client";

// Bookings paid through the site (the `bookings` table), as a list Brandon can
// act on: who, what, total / paid / still due, when the balance is due, and
// the balance link to copy or text. Rows are built by lib/money-view.js.
// Nothing here messages a client — "Text it" opens his own Messages app.

import { useState } from "react";
import Link from "next/link";
import { usd } from "../lib/money-view";

function CopyLink({ text }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); }
    catch { window.prompt("Copy:", text); }
  }
  return <button type="button" className={"achip" + (done ? " is-done" : "")} onClick={copy}>{done ? "Copied ✓" : "Copy balance link"}</button>;
}

// The day the balance counts back from (it is due 14 days before). A booking
// with no day on file put a "date I can't read" line in the morning email
// every day; 2026-12-04, Brandon: "shouldn't I be able to fix the date or edit
// this". Pick the day, Save: /api/admin/bookings writes it and hands back the
// row with its real due date.
function SetDate({ row, onSaved, onClose }) {
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function save(e) {
    e.preventDefault();
    if (!date || busy) return;
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/admin/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "date", id: row.id, date }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Could not save (${res.status})`);
      onSaved(json.row);
    } catch (err) { setMsg(err.message); }
    finally { setBusy(false); }
  }
  return (
    <form className="sm-bal-date" onSubmit={save}>
      <label><span>What day is it?</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} autoFocus required /></label>
      <button type="submit" className="abtn" disabled={!date || busy}>{busy ? "Saving…" : "Save the date"}</button>
      <button type="button" className="achip" onClick={onClose}>Cancel</button>
      {msg && <p className="cform-error" role="alert">{msg}</p>}
    </form>
  );
}

// rows: bookingView() objects · profiles: { email: clientId } (optional) ·
// showName: false on a client's own profile, where the name is the page title.
export default function BalanceList({ rows, profiles = {}, showName = true }) {
  const [fixed, setFixed] = useState({}); // booking id → the row after its date was saved here
  const [dating, setDating] = useState(null); // the booking whose date box is open
  return (
    <ul className="sm-bal">
      {rows.map((r0) => {
        const r = fixed[r0.id] || r0;
        const open = r.owedCents > 0 && r.state !== "closed";
        const first = (r.name || "").trim().split(/\s+/)[0] || "there";
        const sms = r.link && r.phone
          ? `sms:${r.phone.replace(/[^\d+]/g, "")}&body=${encodeURIComponent(`Hi ${first}, it's Brandon. Here's the link for the balance on your ${r.label} (${usd(r.owedCents)}): ${r.link}`)}`
          : "";
        const what = [showName ? r.label : "", r.event, r.bookedOn && `booked ${r.bookedOn}`].filter(Boolean).join(" · ");
        return (
          <li key={r.id} className={`is-${r.state}`}>
            <div className="sm-bal-who">
              <strong>{showName ? r.name || r.email || "Booking" : r.label}</strong>
              {what && <em>{what}</em>}
              <em>{usd(r.totalCents)} total · {usd(r.paidCents)} paid</em>
              <span className="sm-bal-due">
                {r.owedCents > 0 ? <b>{usd(r.owedCents)} due</b> : null}
                {r.owedCents > 0 ? " · " : ""}{r.due}
              </span>
            </div>
            <div className="sm-bal-actions">
              {open && dating !== r.id && <button type="button" className={"achip" + (r.state === "unclear" ? " achip-primary" : "")} onClick={() => setDating(r.id)}>{r.state === "unclear" ? "Set the date" : "Change the date"}</button>}
              {r.link && <CopyLink text={r.link} />}
              {sms && <a className="achip" href={sms}>Text it</a>}
              {r.owedCents > 0 && !r.link && <span className="sm-bal-nolink">No balance link for this one — send an invoice from Stripe.</span>}
              {profiles[r.email] && <Link className="achip" href={`/portal/admin/clients/${profiles[r.email]}`}>Profile</Link>}
            </div>
            {dating === r.id && <SetDate row={r} onClose={() => setDating(null)} onSaved={(row) => { setFixed((f) => ({ ...f, [r.id]: row })); setDating(null); }} />}
          </li>
        );
      })}
    </ul>
  );
}
