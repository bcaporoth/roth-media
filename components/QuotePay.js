"use client";

// Step 3 of /q/<token>: the bill, and two ways to pay it. "I'll pay by check"
// leaves the bill open until Brandon taps Mark paid in Studio.

import { useState } from "react";

export default function QuotePay({ token, amount, card = true, byCheck = false, siteOnly = false, upkeep = "", payTo }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  async function choose(action) {
    setBusy(action); setErr("");
    try {
      const res = await fetch("/api/q", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, token }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Something went wrong");
      window.location.assign(j.url || `/q/${token}`);
    } catch (e) { setBusy(""); setErr(e.message); }
  }
  return (
    <div className="pf-go">
      {err && <p className="cx-error" role="alert">{err}</p>}
      {byCheck && (
        <div className="pf-check" role="status">
          <h3>We&apos;re waiting on your check</h3>
          <dl>
            <div><dt>Make it out to</dt><dd>{payTo}</dd></div>
            <div><dt>Amount</dt><dd>{amount}</dd></div>
            <div><dt>Get it to Brandon</dt><dd>Hand it over in person, or text <a href="sms:+18455494425">845-549-4425</a> for where to mail it.</dd></div>
          </dl>
          <p>{siteOnly ? "I start on your website" : "Your date is locked in"} when the check arrives. This page changes to Step 4 then.</p>
        </div>
      )}
      {card && <button type="button" className={`cx-btn ${byCheck ? "cx-btn--ghost" : "cx-btn--light"} cx-btn--xl cx-btn--block`} disabled={Boolean(busy)} onClick={() => choose("card")}>{busy === "card" ? "Opening secure checkout…" : byCheck ? `Pay ${amount} by card instead` : `Pay ${amount} by card`}</button>}
      {!byCheck && <button type="button" className="cx-btn cx-btn--ghost cx-btn--xl cx-btn--block" disabled={Boolean(busy)} onClick={() => choose("check")}>{busy === "check" ? "Saving…" : "I'll pay by check"}</button>}
      {card && <p className="cx-help">Card, Apple Pay or Google Pay through Stripe. Receipt by email.{upkeep ? ` ${upkeep}` : ""}</p>}
    </div>
  );
}
