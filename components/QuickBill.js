"use client";

// Client page → Quotes & payments → "Quick bill" (2026-12-04). Brandon: "I'm
// going to quote Nicole for the drone work I did. I should just see a button
// for 175. I push it, and then it shows up on her end. She pushes it, and she
// can pay very easily." Tap a price to add it (tap again for one more), then
// one button makes a plain invoice (agreements table, kind "invoice": no
// signing, just Pay) that shows at the top of their portal home. Nothing is
// emailed on its own: the portal shows it, and once it is made you can email
// it with the invoice attached (EmailPaper), print it, or copy the link.
//
// 2026-12-16: "Any amount" row on top. Brandon: "do allow me to just make
// one-off invoices for any amount that I would like." Type what it's for and
// the dollars, tap Add, and it joins the same bill as the price tiles.

import { useEffect, useState } from "react";
import { BILL_DAYS, billNote, shootNote, upkeepNote } from "../lib/agreements";
import { addDays, todayNY } from "../lib/proposal-ready";
import { billLine, groupBlocks, needsShoot, optionTotals } from "../lib/quotes";
import EmailPaper from "./EmailPaper";
import CopyButton from "./CopyButton";
import PriceTile, { shortName } from "./PriceTile";

async function post(path, payload) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}
const dollars = (n) => { const v = Number(n || 0); return "$" + v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); };

export default function QuickBill({ client, business = "", noEmail = false, onMade = null }) {
  const [menu, setMenu] = useState(null); // { rate, blocks } from the quote builder's price list
  const [picked, setPicked] = useState({}); // block id → how many
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(null); // { url, total, what }
  const [msg, setMsg] = useState("");
  const [custom, setCustom] = useState([]); // [{ id, what, amount }] typed by hand
  const [cWhat, setCWhat] = useState("");
  const [cAmt, setCAmt] = useState("");
  const [due, setDue] = useState(() => addDays(todayNY(), BILL_DAYS));
  const [shootDay, setShootDay] = useState("");
  const [shootTime, setShootTime] = useState("");
  const [billTo, setBillTo] = useState(business); // the business on the invoice; empty = just their name

  useEffect(() => {
    post("/api/admin/quotes", { action: "list" })
      .then((j) => setMenu({ rate: j.settings?.rate || 125, blocks: j.settings?.blocks || [] }))
      .catch((e) => setMsg(e.message));
  }, []);

  const first = String(client.name || "").trim().split(/\s+/)[0] || "them";
  const priceOf = (b) => optionTotals({ lines: [{ ...b, qty: 1 }] }, menu?.rate || 125).total;
  const lines = [
    ...(menu?.blocks || []).filter((b) => picked[b.id] > 0).map((b) => ({ id: b.id, name: shortName(b.name), n: picked[b.id], each: priceOf(b), details: billLine({ ...b, block: b.id, qty: 1 }).details })),
    ...custom.map((c) => ({ id: c.id, name: c.what, n: 1, each: c.amount, custom: true })),
  ];
  const total = Math.round(lines.reduce((a, l) => a + l.each * l.n, 0) * 100) / 100;
  const hasShoot = needsShoot(Object.keys(picked).filter((id) => picked[id] > 0).map((block) => ({ block })));
  const nameOf = (l) => (l.n > 1 ? `${l.n} × ${l.name}` : l.name);
  const what = lines.map(nameOf).join(", ");
  const typedAmt = Math.round(Number(String(cAmt).replace(/[$,\s]/g, "")) * 100) / 100;
  const canAdd = cWhat.trim() && typedAmt > 0;

  const tap = (id) => { setMade(null); setMsg(""); setPicked((p) => ({ ...p, [id]: (p[id] || 0) + 1 })); };
  const drop = (l) => (l.custom
    ? setCustom((c) => c.filter((x) => x.id !== l.id))
    : setPicked((p) => { const n = { ...p }; delete n[l.id]; return n; }));
  function addCustom(e) {
    e.preventDefault();
    if (!canAdd) return;
    setMade(null); setMsg("");
    setCustom((c) => [...c, { id: "c" + Date.now(), what: cWhat.trim().slice(0, 120), amount: typedAmt }]);
    setCWhat(""); setCAmt("");
  }

  async function send() {
    if (!total || busy) return;
    if (total < 1 || total > 20000) { setMsg("A bill has to be between $1 and $20,000."); return; }
    setBusy(true); setMsg("");
    try {
      const r = await post("/api/admin/agreements", {
        kind: "invoice", name: client.name || client.email, email: client.email, phone: client.phone || "",
        business: billTo.trim(), amount: total, period: what.slice(0, 60),
        // Each thing with its price and what they get (lib/agreements.js).
        note: billNote(lines.map((l) => ({ name: nameOf(l), cents: Math.round(l.each * l.n * 100), details: l.details })), {
          notes: [(shootDay || hasShoot) && shootNote(shootDay, shootTime), picked.website > 0 && !picked.upkeep && upkeepNote], due,
        }),
      });
      setMade({ id: r.id, url: r.url, total, what });
      // The page lists it right away under "Bills and quotes".
      if (onMade) onMade({ id: r.id, url: r.url, total, what: what.slice(0, 60) });
      setPicked({}); setCustom([]); setShootDay(""); setShootTime("");
    } catch (e) { setMsg(e.message); }
    finally { setBusy(false); }
  }

  return (
    <section className="cprof-card cprof-mtab qbill" id="quick-bill">
      <div className="cprof-cardhead"><h2>Quick bill</h2></div>
      {noEmail ? (
        <p className="gcard-meta">Add their email in Settings first. The bill shows up in their portal, and they sign in with that email.</p>
      ) : (
        <>
          <form className="qbill-any" onSubmit={addCustom}>
            <p className="qp-title">Any amount</p>
            <div className="qbill-anyrow">
              <input className="qbill-anywhat" value={cWhat} onChange={(e) => setCWhat(e.target.value)} maxLength={120} placeholder="What it's for, like Drone shots" aria-label="What the bill is for" />
              <span className="qbill-anyamt">
                <span aria-hidden="true">$</span>
                <input value={cAmt} onChange={(e) => setCAmt(e.target.value)} inputMode="decimal" placeholder="0" aria-label="Amount in dollars" />
              </span>
              <button type="submit" className="qbill-anyadd" disabled={!canAdd}>Add</button>
            </div>
          </form>
          {!menu ? (!msg && <p className="gcard-meta">Loading your prices…</p>) : <p className="gcard-meta">Or tap what you did. Tap again for one more.</p>}
          {menu && groupBlocks(menu.blocks.filter((b) => priceOf(b) > 0)).map((g) => (
            <div key={g.title} className="qp-group">
              <p className="qp-title">{g.title}</p>
              <div className="qbill-taps">
                {g.rows.map((b) => (
                  <PriceTile key={b.id} b={b} price={dollars(priceOf(b))} n={picked[b.id] || 0} onAdd={() => tap(b.id)} />
                ))}
              </div>
            </div>
          ))}
          {lines.length > 0 && (
            <div className="qbill-cart">
              <ul>
                {lines.map((l) => (
                  <li key={l.id}>
                    <span>{l.n > 1 ? `${l.n} × ` : ""}{l.name}</span>
                    <strong>{dollars(l.each * l.n)}</strong>
                    <button type="button" className="qbill-x" onClick={() => drop(l)} aria-label={`Take off ${l.name}`}>Remove</button>
                  </li>
                ))}
              </ul>
              <label className="cpn-f qbill-to"><span>Business name on the invoice <small>leave it empty for just {client.name || "their name"}</small></span><input value={billTo} onChange={(e) => setBillTo(e.target.value)} maxLength={160} /></label>
              <div className="qbill-days">
                <label className="cpn-f"><span>Pay by</span><input type="date" value={due} min={todayNY()} onChange={(e) => setDue(e.target.value)} /></label>
                <label className="cpn-f"><span>Shoot date <small>if you have one</small></span><input type="date" value={shootDay} onChange={(e) => setShootDay(e.target.value)} /></label>
                {shootDay && <label className="cpn-f"><span>Shoot time <small>if you know it</small></span><input value={shootTime} onChange={(e) => setShootTime(e.target.value)} maxLength={60} placeholder="9 AM to 12 PM" /></label>}
              </div>
              {(hasShoot || shootDay) && <p className="gcard-meta">{shootDay ? "You can change the date later in Money, Invoices." : "No date yet? Leave it empty. The invoice says it's to be scheduled, and you add it later in Money, Invoices."}</p>}
              <button type="button" className="abtn qbill-send" onClick={send} disabled={busy}>
                {busy ? "Putting it in…" : `Put ${dollars(total)} in ${first}'s portal`}
              </button>
              <p className="gcard-meta">Nothing gets emailed yet. It shows at the top of {first}&apos;s portal with a Pay button, and you can email it next.</p>
            </div>
          )}
          {made && (
            <div className="qbill-made" role="status">
              <p><strong>Done.</strong> {dollars(made.total)} for {made.what} is in {first}&apos;s portal now. {first} taps it and pays.</p>
              <div className="gcard-actions">
                <EmailPaper key={made.id} id={made.id} className="abtn" label={`Email ${first} the invoice`} />
                <a className="achip" href={`${made.url}/pdf`} target="_blank" rel="noreferrer">Print it</a>
                <CopyButton className="achip" text={made.url} label="Copy the pay link" />
                <a className="achip" href={made.url} target="_blank" rel="noreferrer">See what {first} sees</a>
              </div>
            </div>
          )}
          {msg && <p className="cform-error" role="alert">{msg}</p>}
        </>
      )}
    </section>
  );
}
