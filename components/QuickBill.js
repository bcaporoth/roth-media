"use client";

// Client page → Quotes & payments → "Quick bill" (2026-12-04). Brandon: "I'm
// going to quote Nicole for the drone work I did. I should just see a button
// for 175. I push it, and then it shows up on her end. She pushes it, and she
// can pay very easily." Tap a price to add it (tap again for one more), then
// one button makes a plain invoice (agreements table, kind "invoice": no
// signing, just Pay) that shows at the top of their portal home. Nothing is
// emailed or texted: the portal shows it, and the link is here to copy.

import { useEffect, useState } from "react";
import { groupBlocks, optionTotals } from "../lib/quotes";
import CopyButton from "./CopyButton";

async function post(path, payload) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}
const dollars = (n) => "$" + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
// "Small project: up to 4 hours…" → "Small project" on the button.
const shortName = (name) => String(name || "").split(":")[0].trim();

export default function QuickBill({ client, noEmail = false }) {
  const [menu, setMenu] = useState(null); // { rate, blocks } from the quote builder's price list
  const [picked, setPicked] = useState({}); // block id → how many
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(null); // { url, total, what }
  const [msg, setMsg] = useState("");

  useEffect(() => {
    post("/api/admin/quotes", { action: "list" })
      .then((j) => setMenu({ rate: j.settings?.rate || 125, blocks: j.settings?.blocks || [] }))
      .catch((e) => setMsg(e.message));
  }, []);

  const first = String(client.name || "").trim().split(/\s+/)[0] || "them";
  const priceOf = (b) => optionTotals({ lines: [{ ...b, qty: 1 }] }, menu?.rate || 125).total;
  const lines = (menu?.blocks || []).filter((b) => picked[b.id] > 0).map((b) => ({ b, n: picked[b.id], each: priceOf(b) }));
  const total = lines.reduce((a, l) => a + l.each * l.n, 0);
  const what = lines.map((l) => (l.n > 1 ? `${l.n} × ${shortName(l.b.name)}` : shortName(l.b.name))).join(", ");

  const tap = (id) => { setMade(null); setMsg(""); setPicked((p) => ({ ...p, [id]: (p[id] || 0) + 1 })); };
  const drop = (id) => setPicked((p) => { const n = { ...p }; delete n[id]; return n; });

  async function send() {
    if (!total || busy) return;
    setBusy(true); setMsg("");
    try {
      const r = await post("/api/admin/agreements", {
        kind: "invoice", name: client.name || client.email, email: client.email, phone: client.phone || "",
        business: client.business || "", amount: total, period: what.slice(0, 60),
        note: what.length > 60 ? what : "",
      });
      setMade({ url: r.url, total, what });
      setPicked({});
    } catch (e) { setMsg(e.message); }
    finally { setBusy(false); }
  }

  return (
    <section className="cprof-card cprof-mtab qbill" id="quick-bill">
      <div className="cprof-cardhead"><h2>Quick bill</h2></div>
      {noEmail ? (
        <p className="gcard-meta">Add their email in Settings first. The bill shows up in their portal, and they sign in with that email.</p>
      ) : !menu ? (
        <p className="gcard-meta">{msg || "Loading your prices…"}</p>
      ) : (
        <>
          <p className="gcard-meta">Tap what you did. Tap again for one more.</p>
          {groupBlocks(menu.blocks.filter((b) => priceOf(b) > 0)).map((g) => (
            <div key={g.title} className="qp-group">
              <p className="qp-title">{g.title}</p>
              <div className="qbill-taps">
                {g.rows.map((b) => (
                  <button key={b.id} type="button" className={"qbill-tap" + (picked[b.id] ? " is-on" : "")} onClick={() => tap(b.id)} title={b.name}>
                    <span className="qbill-name">{shortName(b.name)}</span>
                    <span className="qbill-price">{dollars(priceOf(b))}</span>
                    {picked[b.id] > 0 && <em className="qbill-n">×{picked[b.id]}</em>}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {lines.length > 0 && (
            <div className="qbill-cart">
              <ul>
                {lines.map((l) => (
                  <li key={l.b.id}>
                    <span>{l.n > 1 ? `${l.n} × ` : ""}{shortName(l.b.name)}</span>
                    <strong>{dollars(l.each * l.n)}</strong>
                    <button type="button" className="qbill-x" onClick={() => drop(l.b.id)} aria-label={`Take off ${shortName(l.b.name)}`}>Remove</button>
                  </li>
                ))}
              </ul>
              <button type="button" className="abtn qbill-send" onClick={send} disabled={busy}>
                {busy ? "Putting it in…" : `Put ${dollars(total)} in ${first}'s portal`}
              </button>
              <p className="gcard-meta">Nothing gets emailed. It shows at the top of {first}&apos;s portal with a Pay button.</p>
            </div>
          )}
          {made && (
            <div className="qbill-made" role="status">
              <p><strong>Done.</strong> {dollars(made.total)} for {made.what} is in {first}&apos;s portal now. {first} taps it and pays.</p>
              <div className="gcard-actions">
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
