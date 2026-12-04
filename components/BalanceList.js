"use client";

// Bookings paid through the site (the `bookings` table), as a list Brandon can
// act on: who, what, total / paid / still due, when the balance is due, and
// the balance link to copy or text. Rows are built by lib/money-view.js.
// Nothing here messages a client — "Text it" opens his own Messages app.

import { useState } from "react";
import Link from "next/link";
import { usd } from "../lib/money-view";
import { parseEventDate } from "../lib/balances";

function CopyLink({ text }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); }
    catch { window.prompt("Copy:", text); }
  }
  return <button type="button" className={"achip" + (done ? " is-done" : "")} onClick={copy}>{done ? "Copied ✓" : "Copy balance link"}</button>;
}

// Edit a booking: the day, the total, what is paid so far. A booking with no
// day on file put a "date I can't read" line in the morning email every day;
// 2026-12-04, Brandon: "shouldn't I be able to fix the date or edit this",
// then on the first date-only version: "can I not edit this?" Save sends it to
// /api/admin/bookings, which hands back the row with its real due date.
const isoDay = (text) => { const d = parseEventDate(text); return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : ""; };
function EditBooking({ row, onSaved, onClose }) {
  const [date, setDate] = useState(isoDay(row.event));
  const [total, setTotal] = useState(String(row.totalCents / 100));
  const [paid, setPaid] = useState(String(row.paidCents / 100));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const left = Math.max(0, (Number(total) || 0) - (Number(paid) || 0));
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/admin/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "edit", id: row.id, date, total, paid }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Could not save (${res.status})`);
      onSaved(json.row);
    } catch (err) { setMsg(err.message); }
    finally { setBusy(false); }
  }
  return (
    <form className="sm-bal-date" onSubmit={save}>
      <label><span>What day is it?</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label><span>Total $</span><input type="number" min="0" step="0.01" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} required /></label>
      <label><span>Paid so far $</span><input type="number" min="0" step="0.01" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} required /></label>
      <p className="sm-bal-left">{left > 0 ? `${usd(Math.round(left * 100))} still due after you save.` : "Paid in full after you save."}</p>
      <div className="sm-bal-save">
        <button type="submit" className="abtn" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="achip" onClick={onClose}>Cancel</button>
      </div>
      {msg && <p className="cform-error" role="alert">{msg}</p>}
    </form>
  );
}

// rows: bookingView() objects · profiles: { email: clientId } (optional) ·
// showName: false on a client's own profile, where the name is the page title.
export default function BalanceList({ rows, profiles = {}, showName = true }) {
  const [fixed, setFixed] = useState({}); // booking id → the row after its date was saved here
  const [dating, setDating] = useState(null); // the booking whose Edit box is open
  return (
    <ul className="sm-bal">
      {rows.map((r0) => {
        const r = fixed[r0.id] || r0;
        const open = r.state !== "closed"; // refunded or cancelled ones stay as they are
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
              {open && dating !== r.id && <button type="button" className={"achip" + (r.state === "unclear" ? " achip-primary" : "")} onClick={() => setDating(r.id)}>{r.state === "unclear" ? "Edit · set the date" : "Edit"}</button>}
              {r.link && <CopyLink text={r.link} />}
              {sms && <a className="achip" href={sms}>Text it</a>}
              {r.owedCents > 0 && !r.link && <span className="sm-bal-nolink">No balance link for this one — send an invoice from Stripe.</span>}
              {profiles[r.email] && <Link className="achip" href={`/portal/admin/clients/${profiles[r.email]}`}>Profile</Link>}
            </div>
            {dating === r.id && <EditBooking row={r} onClose={() => setDating(null)} onSaved={(row) => { setFixed((f) => ({ ...f, [r.id]: row })); setDating(null); }} />}
          </li>
        );
      })}
    </ul>
  );
}
