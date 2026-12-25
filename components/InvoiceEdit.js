"use client";

// Studio → Billing → Invoices → Edit invoice (2026-12-25): change an invoice
// that isn't paid yet. One box per item, its price, and what they get, one
// thing per line. The words are checked and saved by api/admin/agreements.

import { useState } from "react";

const usd = (cents) => "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });
const centsOf = (t) => Math.round(Number(String(t).replace(/[$,\s]/g, "")) * 100) || 0;
const byLine = (t) => t.split("\n").map((s) => s.trim()).filter(Boolean);
const rowsFor = (t, min) => Math.max(min, t.split("\n").length + 1);

export default function InvoiceEdit({ x, save, onDone, onCancel }) {
  const [lines, setLines] = useState(() => x.edit.lines.map((l, i) => ({ id: i, name: l.name, price: String(l.cents / 100), details: l.details.join("\n") })));
  const [included, setIncluded] = useState(x.edit.included.join("\n"));
  const [notes, setNotes] = useState(x.edit.notes.join("\n"));
  const [due, setDue] = useState(x.edit.due);
  const [business, setBusiness] = useState(x.edit.business);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const total = lines.reduce((a, l) => a + centsOf(l.price), 0);
  const first = x.name.split(/\s+/)[0] || "They";
  const set = (id, patch) => setLines((all) => all.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  async function submit(e) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      await save({ id: x.id, edit: {
        was: x.edit.was, due, business: business.trim(), included: byLine(included), notes: byLine(notes),
        lines: lines.map((l) => ({ name: l.name, cents: centsOf(l.price), details: byLine(l.details) })),
      } });
      onDone();
    } catch (er) { setErr(er.message); setBusy(false); }
  }

  return (
    <form className="ivb-edit" onSubmit={submit} aria-label={`Edit ${first}'s invoice`}>
      {lines.map((l, i) => (
        <fieldset key={l.id}>
          <legend>Item {i + 1}</legend>
          <div className="ivb-item">
            <label className="cpn-f"><span>What it is</span><input value={l.name} onChange={(e) => set(l.id, { name: e.target.value })} maxLength={120} required /></label>
            <label className="cpn-f"><span>Price in dollars</span><input value={l.price} onChange={(e) => set(l.id, { price: e.target.value })} inputMode="decimal" required /></label>
          </div>
          <label className="cpn-f"><span>What they get <small>one thing per line</small></span><textarea value={l.details} rows={rowsFor(l.details, 3)} onChange={(e) => set(l.id, { details: e.target.value })} /></label>
          {lines.length > 1 && <button type="button" className="achip" onClick={() => setLines((all) => all.filter((o) => o.id !== l.id))} aria-label={`Remove ${l.name || `item ${i + 1}`}`}>Remove this item</button>}
        </fieldset>
      ))}
      <button type="button" className="achip" onClick={() => setLines((all) => [...all, { id: Math.max(-1, ...all.map((l) => l.id)) + 1, name: "", price: "", details: "" }])}>+ Add an item</button>
      <label className="cpn-f"><span>Also included, no charge <small>one per line</small></span><textarea value={included} rows={rowsFor(included, 2)} onChange={(e) => setIncluded(e.target.value)} /></label>
      <label className="cpn-f"><span>Good to know <small>one note per line</small></span><textarea value={notes} rows={rowsFor(notes, 2)} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="ivb-item">
        <label className="cpn-f"><span>Business name <small>empty for just their name</small></span><input value={business} onChange={(e) => setBusiness(e.target.value)} maxLength={160} /></label>
        <label className="cpn-f"><span>Pay by</span><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
      </div>
      <p className="ivb-newtotal" role="status">New total <strong>{usd(total)}</strong>{total !== x.cents && <span>It was {usd(x.cents)}</span>}</p>
      {err && <p className="cform-error" role="alert">{err}</p>}
      <div className="gcard-actions">
        <button type="submit" className="abtn" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
        <button type="button" className="achip" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
      <p className="gcard-meta">{first} sees the new version on the same link. Nothing is emailed.{x.shoot ? " The shoot date is changed on the invoice itself, under Shoot date." : ""}</p>
    </form>
  );
}
