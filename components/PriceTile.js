"use client";

// One price box (the quote form and Quick bill share it). Tap the box to add
// it. 2026-12-04, Brandon: "having a small drop down arrow in the boxes like
// Small project, and then when hit it drops down the info of what they get
// only. No adjusting of price at all." So the small arrow opens the words,
// nothing to change in there.

import { useState } from "react";

// "Small project: up to 4 hours…" → "Small project" on the box.
export const shortName = (name) => String(name || "").split(":")[0].trim();

// What they get, as short lines: the note on the price, or the words after the
// colon in its name.
export function whatTheyGet(b) {
  const note = /set your price/i.test(b?.note || "") ? "" : String(b?.note || "").trim();
  const name = String(b?.name || "");
  const rest = name.includes(":") ? name.slice(name.indexOf(":") + 1).trim() : "";
  const words = note || rest;
  if (!words) return [];
  const parts = words.includes(" · ") ? words.split(" · ") : [words];
  return parts.map((p) => p.trim()).filter(Boolean).map((p) => p.charAt(0).toUpperCase() + p.slice(1));
}

export default function PriceTile({ b, price, n = 0, onAdd }) {
  const [open, setOpen] = useState(false);
  const what = whatTheyGet(b);
  const name = shortName(b.name);
  return (
    <div className={"qbill-tap" + (n ? " is-on" : "") + (open ? " is-open" : "")}>
      <button type="button" className="qbill-tapmain" onClick={onAdd} title={b.name}>
        <span className="qbill-name">{name}</span>
        <span className="qbill-price">{price}</span>
      </button>
      {n > 0 && <em className="qbill-n">×{n}</em>}
      {what.length > 0 && (
        <button type="button" className="qbill-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}
          aria-label={open ? `Hide what they get with ${name}` : `Show what they get with ${name}`}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
      )}
      {open && what.length > 0 && (
        <ul className="qbill-what" aria-label={`What they get with ${name}`}>
          {what.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}
    </div>
  );
}
