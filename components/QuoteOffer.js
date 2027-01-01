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
import { BUNDLE_DAYS, addDays, eventProblem, readyById, readyWhen, todayNY, withJobNotes } from "../lib/proposal-ready";

const money = (n) => `$${Math.round(Number(n) || 0).toLocaleString("en-US")}`;

export default function QuoteOffer({ token, options, recommended = 0, proposal = "", note = "", when = "", business = "", name = "", goodThrough = "", heard = "", jobNotes = "", dayDate = "", eventDate = "" }) {
  const [step, setStep] = useState(1);
  const [sel, setSel] = useState(options[recommended] ? recommended : 0);
  const [status, setStatus] = useState("idle");
  const [err, setErr] = useState("");
  const top = useRef(null);
  const moved = useRef(false);
  const o = options.find((x) => x.i === sel) || options[0];
  const many = options.length > 1;
  const pay = o.total;
  // Ready-made proposals (lib/proposal-ready.js): the words follow what they
  // pick, and an event needs its date before they sign.
  const [theirs, setTheirs] = useState("");
  const [asked, setAsked] = useState(false);
  const ready = readyById(o.ready);
  const event = eventDate || theirs;
  const dateProblem = ready ? eventProblem(ready.id, event) : "";
  const whenWords = ready ? readyWhen(ready.id, { day: dayDate, event: dateProblem ? "" : event }) : when;
  const heardLines = heard.split("\n").map((l) => l.trim().replace(/^[-•*]\s*/, "")).filter(Boolean);
  const pick = (i) => { setSel(i); setAsked(false); };
  const text = withJobNotes(agreementText("shoot", { proposal: true, client_name: name, business, period: whenWords, amount_cents: pay * 100, lines: o.lines, site: o.site }), jobNotes);
  const accept = () => {
    if (dateProblem) { setAsked(true); document.getElementById("pf-event")?.focus(); return; }
    go(2);
  };

  // Each step starts at its own top.
  useEffect(() => { if (moved.current) { top.current?.scrollIntoView({ block: "start" }); top.current?.focus({ preventScroll: true }); } }, [step]);
  const go = (n) => { moved.current = true; setErr(""); setStep(n); };

  async function onSubmit(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget).entries());
    setStatus("going"); setErr("");
    try {
      const res = await fetch("/api/q", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sign", token, option: o.i, total: pay, eventDate: theirs, signature: d.signature, agree: Boolean(d.agree), website: d.website }) });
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
          {ready && (
            <>
              {heardLines.length > 0 && <ProposalText text={`## What I heard from you\n${heardLines.map((l) => `- ${l}`).join("\n")}`} />}
              {many && (
                <div className="pf-which">
                  <p id="pf-which-q">What are you thinking about?</p>
                  <div role="group" aria-labelledby="pf-which-q">
                    {options.map((x) => <button type="button" key={x.i} aria-pressed={x.i === o.i} onClick={() => pick(x.i)}>{x.label}</button>)}
                  </div>
                </div>
              )}
              <ProposalText text={o.words} />
            </>
          )}
          <section className="pf-price">
            <h2>{many ? "Pricing: pick the one that fits" : "Pricing"}</h2>
            {!ready && when && <p className="cx-help qo-when">Date: {when}</p>}
            <div className={`qo-opts${many ? "" : " is-one"}`} role={many ? "group" : undefined} aria-label={many ? "Your options" : undefined}>
              {options.map((x) => {
                const on = x.i === o.i;
                return (
                  <button type="button" key={x.i} className={`qo-opt${on ? " is-on" : ""}${x.i === recommended && many && !x.ready ? " is-rec" : ""}`} aria-pressed={many ? on : undefined} onClick={() => pick(x.i)} disabled={!many}>
                    {x.i === recommended && many && !x.ready && <span className="qo-flag">Recommended</span>}
                    <span className="qo-name">{x.label}</span>
                    <span className="qo-price">{money(x.total)}</span>
                    {x.onSite && <span className="qo-time">{x.onSite} on site</span>}
                    <ul className="qo-lines">{x.items.map((l, k) => <li key={k}>{l.title}{l.info && <small className="qo-what">{l.info}</small>}</li>)}</ul>
                    {many && <span className="qo-pick">{on ? "✓ Picked" : "Pick this one"}</span>}
                  </button>
                );
              })}
            </div>
            {ready?.event && !eventDate && (
              <label className="mx-field pf-event"><span className="cx-label">When is your event? *</span>
                <input id="pf-event" type="date" className="cx-input" value={theirs} min={addDays(todayNY(), ready.bundle ? BUNDLE_DAYS : 0)} onChange={(e) => { setTheirs(e.target.value); setAsked(Boolean(e.target.value)); }} aria-describedby="pf-event-help" />
                <span className="cx-help" id="pf-event-help">{ready.bundle ? `At least ${BUNDLE_DAYS} days from today to get both at this price. ` : ""}Brandon confirms the date with you.</span>
              </label>
            )}
            {ready && !(ready.event && !eventDate) && whenWords && <p className="cx-help qo-when">Date: {whenWords}</p>}
            {asked && dateProblem && <p className="cx-error" role="alert">{dateProblem}</p>}
          </section>
          <div className="pf-go">
            <button type="button" className="cx-btn cx-btn--light cx-btn--xl cx-btn--block" onClick={accept}>Accept{many ? ` ${o.label}` : ""} · {money(pay)}</button>
            <p className="cx-help">Next: a short agreement to sign. You don&apos;t pay yet.{goodThrough ? ` This proposal is good through ${goodThrough}.` : ""}</p>
          </div>
        </>
      )}

      {step === 2 && (
        <form className="pf-form" onSubmit={onSubmit}>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="cform-honey" aria-hidden="true" />
          <p className="pf-picked"><span>You accepted: <strong>{many ? o.label : o.items.map((l) => l.title).join(" + ")}</strong></span><b>{money(pay)}</b></p>
          <h2 className="sr-only">The agreement</h2>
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
