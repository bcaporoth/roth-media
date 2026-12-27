"use client";

// One tap for Brandon (2026-12-16, "make it brutally easy for me"): copies a
// post link AND opens Epidemic's Safelist page in a new tab. There he
// pastes (Ctrl/Cmd+V) and saves, comes back, taps the big ✓.
// The copy starts first, while this page still has focus, then the tab opens
// in the same tap so no pop-up blocker stops it.
import { useState } from "react";
const SAFELIST_URL = "https://www.epidemicsound.com/account/safelist";

export default function SafelistGo({ url, className = "" }) {
  const [done, setDone] = useState(false);
  function go() {
    try { navigator.clipboard.writeText(url).catch(() => {}); } catch {}
    window.open(SAFELIST_URL, "_blank", "noopener,noreferrer");
    setDone(true);
    setTimeout(() => setDone(false), 4000);
  }
  return (
    <button type="button" className={"sl-go" + (done ? " is-done" : "") + (className ? ` ${className}` : "")} onClick={go} title="Copy the link and open Epidemic's Safelist page" aria-label="Copy the link and open Epidemic's Safelist page">
      <span aria-hidden="true">{done ? "📋 ✓" : "📋 ➜"}</span> {done ? "Copied. Paste on Epidemic" : "Copy + open Epidemic"}
    </button>
  );
}

// The big check: "it's on Epidemic now".
export function SafelistCheck({ on, busy, onClick, name = "" }) {
  return (
    <button type="button" className={"sl-check" + (on ? " is-on" : "")} onClick={onClick} disabled={busy} aria-pressed={Boolean(on)} aria-label={on ? `Undo: ${name} not on Epidemic yet` : `Done: ${name} is on Epidemic`} title={on ? "Undo" : "Done, it's on Epidemic"}>
      {busy ? "…" : "✓"}
    </button>
  );
}
