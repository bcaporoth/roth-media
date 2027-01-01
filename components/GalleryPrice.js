"use client";
// "Price for this gallery" on the Details tab (2026-12-28). Type what it is and
// what it costs: the client can watch everything, and saving unlocks when they
// pay that price. Works without an email on file. Rules: lib/gallery-sale.js.
// The older Download lock (any open bill) shows below it only when no price is set.

import { useEffect, useState } from "react";
import CopyButton from "./CopyButton";
import DownloadLockSwitch from "./DownloadLockSwitch";

async function api(payload) {
  const res = await fetch("/api/admin/gallery", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "set-sale", ...payload }) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

const BLANK = { what: "", amount: "" };
const num = (v) => Number(String(v).replace(/[$,\s]/g, "")) || 0;
const usd = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

const HEAD = {
  open: (st) => `: ${st.amount}, not paid yet`,
  paid: (st) => `: ${st.amount} paid`,
};
const WORDS = {
  none: "No price. Set one and they can watch everything, but saving stays locked until they pay it. They don't need an email on file.",
  open: "Locked. They can watch everything. Saving unlocks by itself the moment this is paid. Send them the gallery link: the Pay button is on it.",
  missing: "Locked, and there is nothing to pay: the invoice for this gallery was cancelled. Set the price again, or take it off to open the gallery.",
  paid: "Paid, so everything here is theirs to save. Another bill won't lock it again.",
};

export default function GalleryPrice({ galleryId, shareToken }) {
  const [st, setSt] = useState(null); // null = loading
  const [lines, setLines] = useState([BLANK]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const show = (j) => {
    setSt(j);
    setEditing(false);
    setLines(j.items?.length ? j.items.map((i) => ({ what: i.what, amount: String(i.amount) })) : [BLANK]);
  };
  useEffect(() => {
    api({ galleryId }).then(show).catch((e) => setError(e.message));
  }, [galleryId]);

  async function run(payload) {
    setBusy(true);
    setError("");
    try {
      show(await api({ galleryId, ...payload }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const save = (e) => {
    e.preventDefault();
    run({ items: lines.filter((l) => l.what.trim() || String(l.amount).trim()).map((l) => ({ what: l.what, amount: num(l.amount) })) });
  };
  const takeOff = () => {
    if (window.confirm("Take the price off? The invoice is cancelled and anyone with the link can save everything.")) run({ off: true });
  };
  const put = (i, k, v) => setLines((ls) => ls.map((l, n) => (n === i ? { ...l, [k]: v } : l)));

  const state = st?.state;
  const total = lines.reduce((n, l) => n + num(l.amount), 0);
  const form = state === "none" || state === "missing" || (state === "open" && editing);
  const tone = state === "open" || state === "missing" ? " is-locked" : state === "paid" ? " is-on" : "";
  return (
    <>
      <section className={"grbox" + tone} aria-label="Price for this gallery">
        <div className="grswitch-text">
          <strong>Price for this gallery{HEAD[state]?.(st) || ""}</strong>
          <span>{WORDS[state] || (error ? "" : "Checking…")}</span>
        </div>
        {state === "open" && !editing && (
          <>
            <ul className="gprice-list">
              {st.items.map((i, n) => <li key={n}><span>{i.what}</span><b>{i.amount ? usd(i.amount) : "Free"}</b></li>)}
            </ul>
            <div className="gprice-row">
              {shareToken && <CopyButton className="achip" text={`https://rothmediaco.com/g/${shareToken}`} label="Copy gallery link" />}
              <a className="achip" href={st.path} target="_blank" rel="noopener">See invoice</a>
              <button type="button" className="achip" onClick={() => setEditing(true)} disabled={busy}>Change price</button>
              <button type="button" className="achip" onClick={takeOff} disabled={busy}>Take price off</button>
            </div>
          </>
        )}
        {form && (
          <form className="gprice" onSubmit={save}>
            {lines.map((l, i) => (
              <div key={i} className="gprice-line">
                <input value={l.what} onChange={(e) => put(i, "what", e.target.value)} maxLength={80} placeholder="What it is, like Raw clips" aria-label={`What item ${i + 1} is`} />
                <span className="gprice-amt">
                  <span aria-hidden="true">$</span>
                  <input value={l.amount} onChange={(e) => put(i, "amount", e.target.value)} inputMode="decimal" placeholder="0" aria-label={`Price of item ${i + 1} in dollars, 0 for free`} />
                </span>
              </div>
            ))}
            {lines.length > 1 && <p className="gprice-hint">Leave a price at 0 to include it free.</p>}
            <div className="gprice-row">
              {lines.length < 10 && <button type="button" className="achip" onClick={() => setLines((ls) => [...ls, BLANK])}>+ Add another</button>}
              <button type="submit" className="abtn" disabled={busy || !(total >= 1)}>{busy ? "Saving…" : total >= 1 ? `Lock it at ${usd(total)}` : "Set price"}</button>
              {editing && <button type="button" className="achip" onClick={() => show(st)} disabled={busy}>Cancel</button>}
              {state === "missing" && <button type="button" className="achip" onClick={takeOff} disabled={busy}>Take price off</button>}
            </div>
          </form>
        )}
        {error && <p className="cform-error" role="status">{error}</p>}
      </section>
      {state === "none" && <DownloadLockSwitch galleryId={galleryId} />}
    </>
  );
}
