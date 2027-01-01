"use client";

// Studio → Money → Invoices → Split it: tick what goes on its own invoice, and
// the client can pay for each one by itself (lib/bill-split.js).

import { useState } from "react";

const usd = (cents) => "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });

export default function InvoiceSplit({ x, save, onDone }) {
  const [open, setOpen] = useState(false);
  const [move, setMove] = useState(() => [x.split.length - 1]);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const first = x.name.split(/\s+/)[0] || "They";
  const sum = (on) => x.split.reduce((a, l, i) => a + (move.includes(i) === on ? l.cents : 0), 0);
  const ok = move.length > 0 && move.length < x.split.length;
  const toggle = (i) => { setErr(""); setMove((m) => (m.includes(i) ? m.filter((k) => k !== i) : [...m, i])); };

  async function submit(e) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try { await save({ split: move, id: x.id, was: x.was }); onDone(); } catch (er) { setErr(er.message); setBusy(false); }
  }

  return (
    <section className="ivb-group">
      <h3>Let {first === "They" ? "them" : first} pay for one thing at a time</h3>
      {!open ? <div className="gcard-actions"><button type="button" className="achip" onClick={() => setOpen(true)}>Split this invoice</button></div> : (
        <form className="ivb-split" onSubmit={submit}>
          <fieldset>
            <legend>Tick what goes on its own invoice</legend>
            {x.split.map((l, i) => (
              <label key={i}><input type="checkbox" checked={move.includes(i)} onChange={() => toggle(i)} /><span>{l.name}</span><b>{usd(l.cents)}</b></label>
            ))}
          </fieldset>
          <p className="gcard-meta" role="status">{ok ? `This invoice becomes ${usd(sum(false))}. The new one is ${usd(sum(true))}. ${first} can pay either one first.` : move.length ? "Leave at least one thing unticked." : "Tick at least one thing."}</p>
          {err && <p className="cform-error" role="alert">{err}</p>}
          <div className="gcard-actions">
            <button type="submit" className="abtn" disabled={!ok || busy}>{busy ? "Splitting…" : "Make two invoices"}</button>
            <button type="button" className="achip" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
          </div>
          <p className="gcard-meta">The link {first} already has keeps working, for what stays. Nothing is emailed.</p>
        </form>
      )}
    </section>
  );
}
