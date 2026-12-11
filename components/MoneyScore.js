"use client";
// The scoreboard at the top of the Money page (2026-12-11). Brandon: "make
// the money page fun for me… i like to gamify things". Plain facts only:
// the month's total counting up, a goal HE sets with a bar that fills and
// four checkpoints, and a race against last month. No made-up targets.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const usd = (cents) => { const n = cents / 100; return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }); };

// Counts from 0 up to the number once, about a second. Still for people who ask for less motion.
function useCountUp(target) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || target <= 0) { setV(target); return; }
    let raf; const t0 = performance.now(); const dur = 1100;
    const tick = (t) => { const p = Math.min(1, (t - t0) / dur); setV(Math.round(target * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

export default function MoneyScore({ paidCents, goalCents, prevCents, prevName, month, isThis, daysLeft, wins, fees = 0 }) {
  const router = useRouter();
  const shown = useCountUp(paidCents);
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(goalCents ? String(goalCents / 100) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fill, setFill] = useState(0);
  const inputRef = useRef(null);

  const pct = goalCents > 0 ? Math.min(100, (paidCents / goalCents) * 100) : 0;
  const hit = goalCents > 0 && paidCents >= goalCents;
  useEffect(() => { const t = setTimeout(() => setFill(pct), 80); return () => clearTimeout(t); }, [pct]);
  useEffect(() => { if (editing) inputRef.current?.focus(); }, [editing]);

  async function saveGoal(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/admin/plate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "goal", dollars: Number(String(val).replace(/[$,\s]/g, "") || 0) }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "That did not save");
      setEditing(false); router.refresh();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  const toGo = Math.max(0, goalCents - paidCents);
  const race = !prevCents ? "" : paidCents > prevCents
    ? `You passed ${prevName} (${usd(prevCents)}) by ${usd(paidCents - prevCents)}.`
    : paidCents === prevCents ? `Tied with ${prevName} at ${usd(prevCents)}.`
    : `${prevName} was ${usd(prevCents)}. ${usd(prevCents - paidCents)} more to pass it.`;

  return (
    <section className={"mscore" + (hit ? " is-hit" : "")} aria-label={`${month} scoreboard`}>
      {hit && <span className="mscore-burst" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ "--i": i }} />)}</span>}
      <p className="mscore-k">{month} so far</p>
      <p className="mscore-num" aria-label={usd(paidCents)}>{usd(shown)}</p>
      <p className="mscore-sub">{wins === 0 ? "No payments yet. The first one starts the bar." : `${wins} payment${wins === 1 ? "" : "s"} in${fees ? ` · Stripe kept ${usd(fees)} in fees` : ""}`}</p>

      {goalCents > 0 ? (
        <div className="mscore-goal">
          <div className="mscore-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Toward your goal">
            <span className="mscore-fill" style={{ width: `${fill}%` }} />
            {[25, 50, 75, 100].map((m) => <span key={m} className={"mscore-dot" + (pct >= m ? " is-on" : "")} style={{ left: `${m}%` }} aria-hidden="true" />)}
          </div>
          <p className="mscore-line">
            <strong>{hit ? `Goal hit: ${usd(goalCents)}.` : `${usd(paidCents)} of ${usd(goalCents)}`}</strong>
            {hit ? (paidCents > goalCents ? ` ${usd(paidCents - goalCents)} over.` : "") : ` · ${usd(toGo)} to go${isThis ? ` · ${daysLeft} day${daysLeft === 1 ? "" : "s"} left` : ""}`}
          </p>
        </div>
      ) : (
        !editing && <p className="mscore-line">No goal set. Pick a number to chase this month.</p>
      )}

      {race && <p className="mscore-race">{race}</p>}

      {editing ? (
        <form className="mscore-form" onSubmit={saveGoal}>
          <label htmlFor="mscore-goal">Goal for a month, in dollars</label>
          <div className="mscore-form-row">
            <input id="mscore-goal" ref={inputRef} inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} placeholder="3000" />
            <button type="submit" className="abtn" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
            <button type="button" className="achip" onClick={() => { setEditing(false); setError(""); }}>Cancel</button>
          </div>
          {error && <p className="cform-error" role="status">{error}</p>}
        </form>
      ) : (
        <button type="button" className="achip mscore-set" onClick={() => setEditing(true)}>{goalCents > 0 ? "Change goal" : "Set a goal"}</button>
      )}
    </section>
  );
}
