"use client";

// Plan Your Shoot (2026-12-01). A short questionnaire at the very start of a
// project (lib/scripts.js SHOOT_PLAN).
//
//   PlanShootForm     the client's side, at the top of their project page:
//                     numbered questions, one Send button, then a confirmation
//                     with the answers and a way to change them.
//   PlanShootEdit     Brandon's side, in the project's name card: the SAME
//                     questions and the SAME answers, in boxes that save as he
//                     types (2026-12-02: "the thing that is synonymous between
//                     myself and the client. We can both edit if we need to").
//
// The answers live on the project (shoot_days.plan) and nowhere else.

import { Fragment, useEffect, useRef, useState } from "react";
import { SHOOT_PLAN, PLAN_BASICS_AT, cleanShootPlan, planMissing, planAnswered, planSent } from "../lib/scripts";

// Always New York, so the server and the browser draw the same date.
const dayOf = (iso) => { try { return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" }); } catch { return ""; } };
const num = (n) => String(n + 1).padStart(2, "0");
const draftKey = (id) => "rm_plan_draft_" + id;

// The small heading above the "On the day" questions (parking, access, a meal…).
function BasicsHead({ at }) {
  if (at !== PLAN_BASICS_AT) return null;
  return <li className="splan-sub"><h3>On the day</h3><p>The basics, so the day runs smooth. Skip any that do not apply.</p></li>;
}

function AutoBox({ id, value, onChange, onBlur, placeholder, invalid }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; } }, [value]);
  return <textarea id={id} ref={ref} rows={1} value={value || ""} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} placeholder={placeholder || ""} maxLength={3000} aria-invalid={invalid || undefined} />;
}

// What they wrote, numbered the same way they answered it.
function AnswerList({ answers }) {
  return (
    <ol className="splan-read">
      {SHOOT_PLAN.map((q, n) => {
        const has = planAnswered(answers, q);
        return (
          <Fragment key={q.id}>
          <BasicsHead at={n} />
          <li className={has ? "" : "is-blank"}>
            <em aria-hidden="true">{num(n)}</em>
            <span>{q.q}</span>
            {q.three
              ? <ul>{(answers[q.id] || []).filter((v) => String(v || "").trim()).map((v, i) => <li key={i}>{v}</li>)}{!has && <li>No answer</li>}</ul>
              : <p>{has ? answers[q.id] : "No answer"}</p>}
          </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

// fold: on a project that already has scripts the unanswered form is one line
// ("7 questions still need an answer") that opens on a tap, so the scripts
// stay the first thing the client sees. A link to #plan opens it.
export function PlanShootForm({ day, onSend, fold = false }) {
  const [plan, setPlan] = useState(day.plan || {});
  const [a, setA] = useState(() => cleanShootPlan(day.plan?.answers || {}));
  const [editing, setEditing] = useState(() => !planSent(day.plan));
  const [missing, setMissing] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fresh, setFresh] = useState(false); // just sent: the confirmation is read out
  const top = useRef(null);
  const sent = planSent(plan);
  const [open, setOpen] = useState(!fold);
  useEffect(() => {
    const look = () => { if (window.location.hash === "#plan") setOpen(true); };
    look();
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, []);
  const owed = planMissing(cleanShootPlan(a)).length;

  // A half-finished form survives a closed tab on this phone.
  useEffect(() => {
    if (sent) return;
    // Their own half-typed words win; a box they left empty keeps what Brandon put there.
    try {
      const d = JSON.parse(window.localStorage.getItem(draftKey(day.id)) || "null");
      if (d) setA((cur) => { const mine = cleanShootPlan(d); return Object.fromEntries(SHOOT_PLAN.map((q) => [q.id, planAnswered(mine, q) ? mine[q.id] : cur[q.id]])); });
    } catch {}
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
          <strong>✓ The plan is filled in.</strong>
          <span>You and Brandon can both change it. Last changed {dayOf(plan.updated_at || plan.sent_at)}.</span>
        </p>
        <details className="splan-mine">
          <summary>The answers</summary>
          <AnswerList answers={a} />
          <button type="button" className="achip" onClick={() => { setEditing(true); setOpen(true); setFresh(false); }}>Change the answers</button>
        </details>
      </section>
    );
  }

  return (
    <section id="plan" ref={top} className={"splan" + (fold ? " is-fold" : "") + (open ? " is-open" : "")} aria-labelledby="splan-h">
      {fold
        ? <h2 id="splan-h" className="splan-foldh"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><span>Plan Your Shoot</span><small>{owed ? `${owed} question${owed === 1 ? "" : "s"} still need${owed === 1 ? "s" : ""} an answer` : "All answered. Open it to save."}</small></button></h2>
        : <h2 id="splan-h">Plan Your Shoot</h2>}
      {open && <>
      <p className="splan-intro">A few questions before we film. You and Brandon both see the answers, and both of you can change them.</p>
      <form onSubmit={send} noValidate>
        <ol className="splan-qs">
          {SHOOT_PLAN.map((q, n) => {
            const bad = missing.includes(q.id);
            return (
              <Fragment key={q.id}>
              <BasicsHead at={n} />
              <li className={bad ? "is-missing" : ""}>
                <em aria-hidden="true">{num(n)}</em>
                <label htmlFor={"splan-" + q.id}>{q.q}{q.optional && !q.basics && <small> Optional</small>}</label>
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
              </Fragment>
            );
          })}
        </ol>
        {error && <p className="cform-error" role="alert">{error}</p>}
        <div className="splan-actions">
          <button type="submit" className="abtn" disabled={busy}>{busy ? "Saving…" : sent ? "Save the changes" : "Save the plan"}</button>
          {sent && <button type="button" className="achip" onClick={() => { setA(cleanShootPlan(plan.answers)); setMissing([]); setError(""); setEditing(false); }}>Cancel</button>}
        </div>
      </form>
      </>}
    </section>
  );
}

export function PlanShootEdit({ day, onSave, onError }) {
  const [a, setA] = useState(() => cleanShootPlan(day.plan?.answers || {}));
  const [state, setState] = useState("saved"); // saved | dirty | saving
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const latest = useRef(a);
  const touched = useRef(new Set());
  const timer = useRef(null);
  const filled = SHOOT_PLAN.filter((q) => planAnswered(a, q)).length;
  const link = `https://rothmediaco.com/portal/days/${day.id}#plan`;
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch {} };
  // Only the boxes he touched go up, so a page left open never wipes what the client sent.
  const save = async () => {
    clearTimeout(timer.current);
    if (!touched.current.size) return;
    const only = [...touched.current];
    touched.current = new Set();
    setState("saving");
    try { await onSave(latest.current, only); if (!touched.current.size) setState("saved"); }
    catch (e) { only.forEach((id) => touched.current.add(id)); setState("dirty"); onError?.(e); }
  };
  const change = (id, v, i) => {
    const next = { ...latest.current, [id]: i === undefined ? v : latest.current[id].map((x, k) => (k === i ? v : x)) };
    latest.current = next; touched.current.add(id);
    setA(next); setState("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(save, 900);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <details className="sday-brief splan-in" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <h2>Plan Your Shoot</h2>
        <span className="gcard-meta" role="status">{state === "saving" ? "Saving…" : state === "dirty" ? "" : filled ? `${filled} of ${SHOOT_PLAN.length} answered · Saved ✓` : "Not answered yet"}</span>
      </summary>
      <p className="splan-wait">Your client sees these same answers, and you can both change them. <button type="button" className="achip" onClick={copy}>{copied ? "Copied ✓" : "Copy their link"}</button></p>
      <ol className="splan-qs">
        {SHOOT_PLAN.map((q, n) => (
          <Fragment key={q.id}>
          <BasicsHead at={n} />
          <li>
            <em aria-hidden="true">{num(n)}</em>
            <label htmlFor={"splan-b-" + q.id}>{q.q}</label>
            {q.three ? (
              <div className="splan-three">
                {[0, 1, 2].map((i) => (
                  <input key={i} id={i === 0 ? "splan-b-" + q.id : undefined} type="text" value={a[q.id][i] || ""} onChange={(e) => change(q.id, e.target.value, i)} onBlur={save} placeholder={String(i + 1)} aria-label={`Must capture, ${i + 1} of 3`} maxLength={300} />
                ))}
              </div>
            ) : (
              <AutoBox id={"splan-b-" + q.id} value={a[q.id]} onChange={(v) => change(q.id, v)} onBlur={save} placeholder={q.hint || ""} />
            )}
          </li>
          </Fragment>
        ))}
      </ol>
    </details>
  );
}
