"use client";

// Plan Your Shoot (2026-12-01). A short questionnaire at the very start of a
// project (lib/scripts.js SHOOT_PLAN).
//
//   PlanShootForm     the client's side, at the top of their project page:
//                     numbered questions, one Send button, then a confirmation
//                     with their answers and a way to change them.
//   PlanShootAnswers  Brandon's side, in the project's name card: what they
//                     wrote, read-only, or "Not answered yet" and their link.
//
// The answers live on the project (shoot_days.plan) and nowhere else.

import { useEffect, useRef, useState } from "react";
import { SHOOT_PLAN, cleanShootPlan, planMissing, planAnswered, planSent } from "../lib/scripts";

// Always New York, so the server and the browser draw the same date.
const dayOf = (iso) => { try { return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" }); } catch { return ""; } };
const num = (n) => String(n + 1).padStart(2, "0");
const draftKey = (id) => "rm_plan_draft_" + id;

function AutoBox({ id, value, onChange, placeholder, invalid }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; } }, [value]);
  return <textarea id={id} ref={ref} rows={1} value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder || ""} maxLength={3000} aria-invalid={invalid || undefined} />;
}

// What they wrote, numbered the same way they answered it.
function AnswerList({ answers }) {
  return (
    <ol className="splan-read">
      {SHOOT_PLAN.map((q, n) => {
        const has = planAnswered(answers, q);
        return (
          <li key={q.id} className={has ? "" : "is-blank"}>
            <em aria-hidden="true">{num(n)}</em>
            <span>{q.q}</span>
            {q.three
              ? <ul>{(answers[q.id] || []).filter((v) => String(v || "").trim()).map((v, i) => <li key={i}>{v}</li>)}{!has && <li>No answer</li>}</ul>
              : <p>{has ? answers[q.id] : "No answer"}</p>}
          </li>
        );
      })}
    </ol>
  );
}

export function PlanShootForm({ day, onSend }) {
  const [plan, setPlan] = useState(day.plan || {});
  const [a, setA] = useState(() => cleanShootPlan(day.plan?.answers || {}));
  const [editing, setEditing] = useState(() => !planSent(day.plan));
  const [missing, setMissing] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fresh, setFresh] = useState(false); // just sent: the confirmation is read out
  const top = useRef(null);
  const sent = planSent(plan);

  // A half-finished form survives a closed tab on this phone.
  useEffect(() => {
    if (sent) return;
    try { const d = JSON.parse(window.localStorage.getItem(draftKey(day.id)) || "null"); if (d) setA(cleanShootPlan(d)); } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const change = (id, v, i) => {
    setA((cur) => {
      const next = { ...cur, [id]: i === undefined ? v : cur[id].map((x, k) => (k === i ? v : x)) };
      try { window.localStorage.setItem(draftKey(day.id), JSON.stringify(next)); } catch {}
      return next;
    });
    if (missing.includes(id)) setMissing((m) => m.filter((x) => x !== id));
  };

  async function send(e) {
    e.preventDefault();
    const clean = cleanShootPlan(a);
    const owed = planMissing(clean);
    setMissing(owed);
    if (owed.length) {
      setError(owed.length === 1 ? "One question still needs an answer." : `${owed.length} questions still need an answer.`);
      const el = document.getElementById("splan-" + owed[0]);
      if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus({ preventScroll: true }); }
      return;
    }
    setBusy(true); setError("");
    try {
      const saved = await onSend(clean);
      setPlan(saved); setA(cleanShootPlan(saved.answers)); setEditing(false); setFresh(true);
      try { window.localStorage.removeItem(draftKey(day.id)); } catch {}
      setTimeout(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
    } catch (err) { setError(err.message || "Couldn't send that. Please try again."); }
    finally { setBusy(false); }
  }

  if (!editing) {
    return (
      <section id="plan" ref={top} className="splan is-sent" aria-labelledby="splan-h">
        <h2 id="splan-h">Plan Your Shoot</h2>
        <p className="splan-done" role="status" aria-live={fresh ? "polite" : "off"}>
          <strong>✓ Brandon has your answers.</strong>
          <span>Sent {dayOf(plan.sent_at)}{plan.updated_at && dayOf(plan.updated_at) !== dayOf(plan.sent_at) ? ` · changed ${dayOf(plan.updated_at)}` : ""}</span>
        </p>
        <details className="splan-mine">
          <summary>Your answers</summary>
          <AnswerList answers={a} />
          <button type="button" className="achip" onClick={() => { setEditing(true); setFresh(false); }}>Change my answers</button>
        </details>
      </section>
    );
  }

  return (
    <section id="plan" ref={top} className="splan" aria-labelledby="splan-h">
      <h2 id="splan-h">Plan Your Shoot</h2>
      <p className="splan-intro">A few questions before we film. Your answers go to Brandon and stay with this project.</p>
      <form onSubmit={send} noValidate>
        <ol className="splan-qs">
          {SHOOT_PLAN.map((q, n) => {
            const bad = missing.includes(q.id);
            return (
              <li key={q.id} className={bad ? "is-missing" : ""}>
                <em aria-hidden="true">{num(n)}</em>
                <label htmlFor={"splan-" + q.id}>{q.q}{q.optional && <small> Optional</small>}</label>
                {q.three ? (
                  <div className="splan-three">
                    {[0, 1, 2].map((i) => (
                      <input key={i} id={i === 0 ? "splan-" + q.id : undefined} type="text" value={a[q.id][i] || ""} onChange={(e) => change(q.id, e.target.value, i)} placeholder={String(i + 1)} aria-label={`Must capture, ${i + 1} of 3`} maxLength={300} aria-invalid={(bad && i === 0) || undefined} />
                    ))}
                  </div>
                ) : (
                  <AutoBox id={"splan-" + q.id} value={a[q.id]} onChange={(v) => change(q.id, v)} placeholder={q.hint} invalid={bad} />
                )}
              </li>
            );
          })}
        </ol>
        {error && <p className="cform-error" role="alert">{error}</p>}
        <div className="splan-actions">
          <button type="submit" className="abtn" disabled={busy}>{busy ? "Sending…" : sent ? "Save my changes" : "Send to Brandon"}</button>
          {sent && <button type="button" className="achip" onClick={() => { setA(cleanShootPlan(plan.answers)); setMissing([]); setError(""); setEditing(false); }}>Cancel</button>}
        </div>
      </form>
    </section>
  );
}

export function PlanShootAnswers({ day }) {
  const plan = day.plan || {};
  const sent = planSent(plan);
  const [copied, setCopied] = useState(false);
  const link = `https://rothmediaco.com/portal/days/${day.id}#plan`;
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch {} };
  return (
    <details className="sday-brief splan-in">
      <summary>
        <h2>Plan Your Shoot</h2>
        <span className="gcard-meta">{sent ? `Answered ${dayOf(plan.sent_at)}${plan.updated_at && dayOf(plan.updated_at) !== dayOf(plan.sent_at) ? `, changed ${dayOf(plan.updated_at)}` : ""}` : "Not answered yet"}</span>
      </summary>
      {sent
        ? <AnswerList answers={cleanShootPlan(plan.answers)} />
        : <p className="splan-wait">Your client answers this at the top of their project page. <button type="button" className="achip" onClick={copy}>{copied ? "Copied ✓" : "Copy their link"}</button></p>}
    </details>
  );
}
