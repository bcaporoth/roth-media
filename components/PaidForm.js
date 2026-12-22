"use client";

import { useState } from "react";
import { PAY_METHODS } from "../lib/paid-by-hand";

const localDay = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };

// Mark paid: how they paid, the check number and the day it came in.
// Check and today are already picked, so a check is: type the number, tap Save.
export default function PaidForm({ what, amount, onSave, onCancel }) {
  const day = localDay(); // the day on his phone, not in London
  const [f, setF] = useState({ method: "check", ref: "", date: day });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form className="cprof-paidform" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onSave(f); setBusy(false); }}>
      <span className="gcard-meta">{what}{amount ? ` · ${amount}` : ""} — paid outside the site</span>
      <span className="cprof-paidrow">
        <select value={f.method} onChange={set("method")} aria-label="How they paid">{Object.entries(PAY_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {f.method !== "cash" && <input value={f.ref} onChange={set("ref")} placeholder={f.method === "check" ? "Check number" : "Note (optional)"} aria-label={f.method === "check" ? "Check number" : "Note"} maxLength={40} inputMode={f.method === "check" ? "numeric" : "text"} autoFocus />}
        <input type="date" value={f.date} max={day} onChange={set("date")} aria-label="Day it came in" />
        <button type="submit" className="abtn" disabled={busy}>{busy ? "Saving…" : "Save as paid"}</button>
        <button type="button" className="achip" onClick={onCancel}>Cancel</button>
      </span>
    </form>
  );
}
