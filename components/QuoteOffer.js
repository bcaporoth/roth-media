"use client";

// Steps 1 and 2 of /q/<token>: read the proposal with the price at the end,
// then the agreement and a typed name. Signing saves the agreement and makes
// the bill, and the page comes back on step 3 (components/QuotePay.js).
// Prices come from the server.

import { useEffect, useRef, useState } from "react";
import AgreementText from "./AgreementText";
import ProposalText from "./ProposalText";
import StepBar from "./StepBar";
import { agreementText } from "../lib/agreements";

const money = (n) => `$${Math.round(Number(n) || 0).toLocaleString("en-US")}`;

export default function QuoteOffer({ token, options, recommended = 0, credit = null, proposal = "", note = "", when = "", business = "", name = "", goodThrough = "" }) {
  const [step, setStep] = useState(1);
  const [sel, setSel] = useState(options[recommended] ? recommended : 0);
  const [status, setStatus] = useState("idle");
  const [err, setErr] = useState("");
  const top = useRef(null);
  const moved = useRef(false);
  const o = options.find((x) => x.i === sel) || options[0];
  const many = options.length > 1;
  // Their gift card: off unless they tick it. Not ticked = it stays on their account.
  const [use, setUse] = useState(false);
  const off = credit && use && o.canUse ? credit.amount : 0;
  const pay = o.total - off;
  const text = agreementText("shoot", { proposal: true, client_name: name, business, period: when, amount_cents: pay * 100, lines: off ? [...o.lines, `${money(off)} off: ${credit.label} (${money(o.total)} before)`] : o.lines });

  // Each step starts at its own top.
  useEffect(() => { if (moved.current) { top.current?.scrollIntoView({ block: "start" }); top.current?.focus({ preventScroll: true }); } }, [step]);
  const go = (n) => { moved.current = true; setErr(""); setStep(n); };

  async function onSubmit(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget).entries());
    setStatus("going"); setErr("");
    try {
      const res = await fetch("/api/q", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sign", token, option: o.i, total: pay, useCredit: off > 0, signature: d.signature, agree: Boolean(d.agree), website: d.website }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Something went wrong");
      window.location.assign(`/q/${token}`);
    } catch (e2) { setStatus("idle"); setErr(e2.message); }
  }

  return (
    <div className="pf" ref={top} tabIndex={-1}>
      <StepBar now={step} />

      {step === 1 && (
        <>
          {note && <p className="qo-note">{note}</p>}
          {proposal && <ProposalText text={proposal} />}
          <section className="pf-price">
            <h2>{many ? "Pricing: pick the one that fits" : "Pricing"}</h2>
            {when && <p className="cx-help qo-when">Date: {when}</p>}
            <div className={`qo-opts${many ? "" : " is-one"}`} role={many ? "radiogroup" : undefined} aria-label={many ? "Your options" : undefined}>
              {options.map((x) => {
                const on = x.i === o.i;
                return (
                  <button type="button" key={x.i} className={`qo-opt${on ? " is-on" : ""}${x.i === recommended && many ? " is-rec" : ""}`} role={many ? "radio" : undefined} aria-checked={many ? on : undefined} onClick={() => setSel(x.i)} disabled={!many}>
                    {x.i === recommended && many && <span className="qo-flag">Recommended</span>}
                    <span className="qo-name">{x.label}</span>
                    <span className="qo-price">{money(x.total)}</span>
                    {x.onSite && <span className="qo-time">{x.onSite} on site</span>}
                    <ul className="qo-lines">{x.items.map((l, k) => <li key={k}>{l.title}{l.info && <small className="qo-what">{l.info}</small>}</li>)}</ul>
                    {many && <span className="qo-pick">{on ? "✓ Picked" : "Pick this one"}</span>}
                  </button>
                );
              })}
            </div>
            {credit && o.canUse && (
              <label className={"qo-gift" + (use ? " is-on" : "")}>
                <input type="checkbox" checked={use} onChange={(e) => setUse(e.target.checked)} />
                <span>
                  <strong>Use my {money(credit.amount)} gift card on this</strong>
                  <small>{use ? `${money(o.total)} becomes ${money(pay)}.` : "Leave it unticked to keep it for another time."} {credit.label}.</small>
                </span>
              </label>
            )}
          </section>
          <div className="pf-go">
            <button type="button" className="cx-btn cx-btn--light cx-btn--xl cx-btn--block" onClick={() => go(2)}>Accept{many ? ` ${o.label}` : ""} · {money(pay)}</button>
            <p className="cx-help">Next: a short agreement to sign. You don&apos;t pay yet.{goodThrough ? ` This proposal is good through ${goodThrough}.` : ""}</p>
          </div>
        </>
      )}

      {step === 2 && (
        <form className="pf-form" onSubmit={onSubmit}>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="cform-honey" aria-hidden="true" />
          <p className="pf-picked"><span>You accepted: <strong>{many ? o.label : o.items.map((l) => l.title).join(" + ")}</strong></span><b>{money(pay)}</b></p>
          <div className="mx-pa-agreement pf-agreement" tabIndex={0} role="region" aria-label="Agreement"><AgreementText text={text} /></div>
          <div className="mx-pa-sign">
            <label className="mx-field"><span className="cx-label">Type your full name to sign *</span><input name="signature" required minLength={2} className="cx-input mx-pa-sigline" autoComplete="name" /></label>
            <label className="cx-check"><input type="checkbox" name="agree" required /> <span>I&apos;ve read this agreement and agree to it{business ? ` for ${business}` : ""}.</span></label>
          </div>
          <div className="pf-go">
            {err && <p className="cx-error" role="alert">{err}</p>}
            <button type="submit" className="cx-btn cx-btn--light cx-btn--xl cx-btn--block" disabled={status === "going"}>{status === "going" ? "Saving…" : "Sign the agreement"}</button>
            <p className="cx-help">Next: your bill, by card or by check.</p>
            <button type="button" className="pf-back" onClick={() => go(1)}>← Back to the proposal</button>
          </div>
        </form>
      )}
    </div>
  );
}
