"use client";
// "Save my 33%" on the Money page (lib/tax-set-aside.js). It shows the exact
// dollars to move for the month, and one button to tap after he has moved it
// in his bank. Studio cannot see his bank and moves nothing: the tick is his word.

import { useState } from "react";
import { useRouter } from "next/navigation";

const usd = (cents) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export default function TaxCard({ month, monthKey, base, need, saved, todo }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function mark(cents) {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/admin/plate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "tax", month: monthKey, cents }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "That did not save. Try again.");
      router.refresh();
    } catch (e) { setError(e.message); }
    setBusy(false);
  }

  if (need <= 0) {
    return (
      <section className="mtax" aria-label="Taxes">
        <span className="mtax-k">Taxes · {month}</span>
        <p className="mtax-line">Nothing to put away yet. When money comes in, 33% of it shows here.</p>
      </section>
    );
  }
  const done = todo <= 0;
  return (
    <section className={"mtax" + (done ? " is-done" : "")} aria-label="Taxes">
      <span className="mtax-k">Taxes · {month}</span>
      {done ? (
        <>
          <strong className="mtax-n"><span aria-hidden="true">✓ </span>{usd(saved)} put away</strong>
          <p className="mtax-line">That covers 33% of the {usd(base)} that came in. If more comes in, this will ask for the rest.</p>
          <button type="button" className="mtax-undo" disabled={busy} onClick={() => mark(0)}>Undo</button>
        </>
      ) : (
        <>
          <strong className="mtax-n">Put away {usd(todo)}</strong>
          <p className="mtax-line">
            33% of the {usd(base)} that came in is {usd(need)}.
            {saved > 0 ? ` You already put away ${usd(saved)}.` : ""} Move it in your bank first, then tap the button.
          </p>
          <button type="button" className="mtax-go" disabled={busy} onClick={() => mark(need)}>{busy ? "Saving…" : `Save my 33% · I put ${usd(todo)} away`}</button>
        </>
      )}
      {error && <p className="mtax-err" role="alert">{error}</p>}
    </section>
  );
}
