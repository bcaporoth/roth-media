"use client";

// A shoot day, for the client (2026-12-30). Brandon's side is ShootDay.js.
// Two views on one address:
//   the day       when and where, what to do before we film (one button each),
//                 the list of scripts, the plan questions, tips
//   one script    (#scr-<id>) read it, then "Looks good" or "Change something".
//                 The phone's own back button goes back to the day.
// `preview`: Brandon looking at what the client sees. Nothing is saved.

import { useCallback, useEffect, useRef, useState } from "react";
import { PlanShootForm } from "./PlanShoot";
import ScriptWords from "./ScriptWords";
import Teleprompter, { promptItems } from "./Teleprompter";
import { cleanBody, cleanShootPlan, fmt12, planMissing, planSent } from "../lib/scripts";
import { clientLines, clientState, goalOf, needsClient, notesOf, setWords, talkLabel, talks, wordsAt } from "../lib/client-script";
import { stripEmph } from "../lib/emphasis";
import { needsScripts } from "../lib/shoot-guides";
import { TIPS_BEFORE, TIPS_ROLLING } from "../lib/talent-tips";

const PHONE = "+18455494425";
const EMAIL = "brandon@rothventures.co";
const STATE = { todo: "To read", reply: "Brandon wrote back", sent: "Brandon has your note", good: "Looks good", filmed: "Filmed" };
const dateLong = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
const noteDay = (iso) => { try { return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }); } catch { return ""; } };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const hashId = () => { const h = window.location.hash; return h.startsWith("#scr-") ? h.slice(5) : ""; };

async function api(payload) {
  let res;
  try { res = await fetch("/api/days", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }); }
  catch { throw new Error("That did not save. Check your signal and try again."); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(json.error || "That did not save. Please try again."); e.status = res.status; e.script = json.script; throw e; }
  return json;
}

export default function ClientDay({ initial, today, printHref = "", things = null, preview = false }) {
  const [day, setDay] = useState(initial);
  const [scripts, setScripts] = useState(initial.scripts || []);
  const [openId, setOpenId] = useState("");
  const [said, setSaid] = useState(""); // what just happened, read out loud too
  const pushed = useRef(false); // we added the script to the phone's history
  const drafts = useRef({}); // half-typed changes, kept while they look around

  const at = scripts.findIndex((s) => s.id === openId);
  const script = at >= 0 ? scripts[at] : null;
  const over = ["filmed", "delivered"].includes(day.status) || Boolean(day.date && day.date < today);
  const isToday = day.date === today && !over;
  const business = day.kind !== "job" && needsScripts(day.shoot_kind || "business");
  const left = scripts.filter(needsClient);

  // The address says which script is open, so back, refresh and links work.
  useEffect(() => {
    const read = () => setOpenId((was) => {
      const id = hashId();
      if (!id) pushed.current = false;
      // Back on the day: land on the script they just left.
      if (was && !id) setTimeout(() => { const el = document.getElementById("row-" + was); el?.scrollIntoView({ block: "center" }); el?.focus({ preventScroll: true }); }, 30);
      return id;
    });
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  // A new script opens at its top, with its name read out.
  useEffect(() => {
    if (!openId) return;
    window.scrollTo(0, 0);
    document.getElementById("cday-h")?.focus({ preventScroll: true });
  }, [openId]);
  const open = (id) => {
    if (openId) window.history.replaceState(null, "", "#scr-" + id);
    else { window.history.pushState(null, "", "#scr-" + id); pushed.current = true; }
    setSaid(""); setOpenId(id);
  };
  const close = () => {
    if (pushed.current) { window.history.back(); return; }
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setOpenId(""); window.scrollTo(0, 0);
  };

  // Brandon may be changing things at the same time.
  const reload = useCallback(async () => {
    if (preview) return;
    try { const r = await api({ action: "load", dayId: initial.id }); setDay(r.day); setScripts(r.day.scripts); } catch { /* next time */ }
  }, [initial.id, preview]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") reload(); }, 30000);
    return () => clearInterval(t);
  }, [reload]);

  const call = (payload) => (preview ? Promise.reject(new Error("You are only looking. Nothing is saved from here.")) : api({ dayId: day.id, ...payload }));
  const replace = (s) => setScripts((all) => all.map((x) => (x.id === s.id ? { ...x, ...s } : x)));

  // On to the next one that still needs them, or back to the day when done.
  const onward = (after, words) => {
    const order = [...after.slice(at + 1), ...after.slice(0, at)];
    const next = order.find(needsClient);
    if (next) { open(next.id); setSaid(words); } else { close(); setSaid(`${words} That was the last script. Thank you!`); }
  };

  return (
    <div className="cday">
      <p className="cday-said" role="status">{said && <span>✓ {said}</span>}</p>
      {script
        ? <OneScript key={script.id} script={script} index={at} total={scripts.length} over={over} call={call} drafts={drafts} onClose={close}
            onPrev={at > 0 ? () => open(scripts[at - 1].id) : null} onNext={at < scripts.length - 1 ? () => open(scripts[at + 1].id) : null}
            onDone={(s, words) => { const after = scripts.map((x) => (x.id === s.id ? { ...x, ...s } : x)); replace(s); onward(after, words); }}
            onNewer={replace} />
        : <TheDay {...{ day, setDay, scripts, left, over, isToday, business, call, open, things, printHref, setSaid }} />}
    </div>
  );
}

function TheDay({ day, setDay, scripts, left, over, isToday, business, call, open, things, printHref, setSaid }) {
  const owed = business && !planSent(day.plan) ? planMissing(cleanShootPlan(day.plan?.answers || {})).length : 0;
  const n = scripts.length;
  const anyTalk = scripts.some((s) => talks(clientLines(s.kind, s.body)));
  const [sawTips, setSawTips] = useState(false);
  const tipsKey = "rm_tips_" + day.id;
  useEffect(() => { try { setSawTips(window.localStorage.getItem(tipsKey) === "1"); } catch { /* private tab */ } }, [tipsKey]);
  const tips = useRef(null);
  const showTips = () => {
    if (tips.current) { tips.current.open = true; tips.current.scrollIntoView({ block: "start" }); tips.current.querySelector("summary")?.focus({ preventScroll: true }); }
    setSawTips(true);
    try { window.localStorage.setItem(tipsKey, "1"); } catch { /* private tab */ }
  };
  const showPlan = () => {
    window.history.replaceState(null, "", "#plan");
    window.dispatchEvent(new Event("hashchange"));
    setTimeout(() => document.getElementById("plan")?.scrollIntoView({ block: "start" }), 30);
  };
  const steps = over ? [] : [
    n > 0 && { id: "read", done: !left.length, name: "Read your scripts", say: left.length ? (left.length === n ? `${plural(n, "short script")}. Tell Brandon each one looks good, or change it.` : `${n - left.length} of ${n} done`) : `All ${n} read`, go: left.length === n ? "Start reading" : "Keep going", on: () => open(left[0].id) },
    business && { id: "plan", done: !owed, name: "Answer a few questions", say: owed ? `${plural(owed, "question")} left, so Brandon can plan the day` : "All answered", go: "Answer them", on: showPlan },
    n > 0 && anyTalk && { id: "tips", done: sawTips, name: "Get ready for the camera", say: "What to wear and how to look natural", go: "See the tips", on: showTips },
  ].filter(Boolean);
  const nextStep = steps.find((s) => !s.done);
  const [from, to] = [day.start_time, day.end_time].map((t) => fmt12(String(t || "").slice(0, 5)));
  const time = from ? `${from}${to ? ` to ${to}` : ""}` : "";

  return (
    <>
      <a className="cday-back" href="/portal?tab=shoots">← Your projects</a>
      <header className="cday-head">
        <p className="cx-kick">{over ? "Filmed" : isToday ? "Today is the day" : day.status === "locked" ? "Your shoot day is set" : "Your shoot day"}</p>
        <h1>{day.title}</h1>
        <dl className="cday-facts">
          <div><dt>When</dt><dd>{day.date ? <>{dateLong(day.date)}{time && <><br />{time}</>}</> : "No date yet. Brandon will set it with you."}</dd></div>
          {day.location && <div><dt>Where</dt><dd>{day.location}</dd></div>}
        </dl>
      </header>

      {steps.length > 0 && (
        <section className="cday-steps" aria-labelledby="cday-steps-h">
          <h2 id="cday-steps-h">{nextStep ? "Before we film" : "You're ready to film"}</h2>
          <ol>
            {steps.map((s, i) => (
              <li key={s.id} className={s.done ? "is-done" : ""}>
                <span className="cday-num" aria-hidden="true">{s.done ? "✓" : i + 1}</span>
                <div><strong>{s.name}{s.done && <span className="cday-sr"> (done)</span>}</strong><p>{s.say}</p></div>
                {!s.done && <button type="button" className={"cx-btn " + (s === nextStep ? "cx-btn--light" : "cx-btn--ghost")} onClick={s.on}>{s.go}</button>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {things}

      {(day.flow || []).length > 0 && (
        <section className="cday-sec">
          <h2>How the day goes</h2>
          <ol className="cday-flow">{day.flow.map((f, i) => <li key={i}><span>{f.time ? fmt12(f.time) : ""}</span><span>{f.text}</span></li>)}</ol>
        </section>
      )}

      {(n > 0 || business) && (
        <section className="cday-sec" aria-labelledby="cday-list-h">
          <h2 id="cday-list-h">{n ? "Your scripts" : "Your scripts are on the way"}</h2>
          {!n && <p className="cday-dim">Brandon is writing them. They will show up right here.</p>}
          {n > 0 && (
            <ol className="cday-list">
              {scripts.map((s, i) => {
                const st = clientState(s);
                const lines = clientLines(s.kind, s.body);
                const bits = [talkLabel(s.kind, s.body, lines), s.body?.on_camera].filter(Boolean).join(" · ");
                return (
                  <li key={s.id}>
                    <a id={"row-" + s.id} href={"#scr-" + s.id} className={"cday-row is-" + st} onClick={(e) => { e.preventDefault(); open(s.id); }}>
                      <span className="cday-num" aria-hidden="true">{st === "good" || st === "filmed" ? "✓" : i + 1}</span>
                      <span className="cday-rowmain">
                        <strong>{s.title || "Untitled"}</strong>
                        {goalOf(s.body).text && <span>{goalOf(s.body).text}</span>}
                        {bits && <small>{bits}</small>}
                      </span>
                      {!(over && st !== "filmed") && <em>{STATE[st]}</em>}
                    </a>
                  </li>
                );
              })}
            </ol>
          )}
          {n > 0 && printHref && <a className="cday-link" href={printHref} target="_blank" rel="noreferrer">Print all the scripts<span className="cday-sr"> (opens a new tab)</span></a>}
        </section>
      )}

      <AboutDay day={day} call={call} onSaved={(notes) => { setDay((d) => ({ ...d, notes })); setSaid("Saved. Brandon sees it too."); }} />

      {business && <PlanShootForm fold day={day} onSend={async (answers) => { const r = await call({ action: "day-plan", answers }); setDay((d) => ({ ...d, plan: r.plan })); return r.plan; }} />}

      {n > 0 && anyTalk && !over && (
        <details className="cday-tips" ref={tips}>
          <summary>Tips for being on camera</summary>
          <h3>Before Brandon gets there</h3>
          <ul>{TIPS_BEFORE.map((t) => <li key={t}>{t}</li>)}</ul>
          <h3>When the camera is on</h3>
          <ul>{TIPS_ROLLING.map((t) => <li key={t}>{t}</li>)}</ul>
        </details>
      )}

      <section className="cday-help" aria-labelledby="cday-help-h">
        <h2 id="cday-help-h">Questions? Ask Brandon.</h2>
        <div><a className="cx-btn cx-btn--ghost" href={`sms:${PHONE}`}>Text 845-549-4425</a><a className="cx-btn cx-btn--ghost" href="/portal/chat">Chat here</a></div>
        <p className="cday-dim">Or email <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
      </section>
    </>
  );
}

// Brandon's notes about the day, as words to read. They can still add to them.
function AboutDay({ day, call, onSaved }) {
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const notes = (day.notes || "").trim();
  if (!notes && !edit) return null;
  async function save(e) {
    e.preventDefault();
    setBusy(true); setError("");
    try { await call({ action: "day-update", patch: { notes: text } }); setEdit(false); onSaved(text); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <section className="cday-sec" aria-labelledby="cday-about-h">
      <h2 id="cday-about-h">About the day</h2>
      {edit ? (
        <form className="cday-form" onSubmit={save}>
          <label htmlFor="cday-about">Change or add anything. Brandon sees it too.</label>
          <Box id="cday-about" value={text} onChange={setText} rows={6} max={4000} />
          {error && <p className="cx-error" role="alert">{error}</p>}
          <div className="cday-btns"><button type="button" className="cx-btn cx-btn--ghost" onClick={() => setEdit(false)}>Cancel</button><button type="submit" className="cx-btn cx-btn--light" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
        </form>
      ) : (
        <>
          <p className="cday-notes">{notes}</p>
          <button type="button" className="cday-link" onClick={() => { setText(day.notes || ""); setEdit(true); }}>Add or change something</button>
        </>
      )}
    </section>
  );
}

function Box({ id, value, onChange, rows = 2, placeholder = "", max = 1200, describedBy = undefined }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; } }, [value]);
  return <textarea ref={ref} id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={max} aria-describedby={describedBy} />;
}

function OneScript({ script, index, total, over, call, drafts, onClose, onPrev, onNext, onDone, onNewer }) {
  const [edit, setEdit] = useState(() => Boolean(drafts.current[script.id]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [prompting, setPrompting] = useState(false);
  const promptBtn = useRef(null);
  const body = cleanBody(script.body);
  const lines = clientLines(script.kind, script.body);
  const goal = goalOf(body);
  const st = clientState(script);
  const notes = notesOf(script).filter((t) => !t.sys);
  const locked = over || st === "filmed";
  const facts = [["On camera", body.on_camera], ["Where", body.where], [body.style === "photos" ? "How many" : "Finished video", body.length]].filter(([, v]) => v);
  const blanks = lines.some((l) => l.type === "say" && /\[[^[\]]+\]/.test(l.text));

  async function good() {
    setBusy(true); setError("");
    try { const r = await call({ action: "script-good", scriptId: script.id, rev: script.rev }); onDone({ id: script.id, thread: r.thread }, `“${script.title || "Script"}” looks good to you.`); }
    catch (e) {
      if (e.status === 409 && e.script) { onNewer(e.script); setError("Brandon just changed this script. Here is the newest one. Have another look."); } else setError(e.message);
      setBusy(false);
    }
  }

  return (
    <article className="cday-one">
      <div className="cday-onetop">
        <button type="button" className="cday-back" onClick={onClose}>← All scripts</button>
        <span>{index + 1} of {total}</span>
      </div>
      <header className="cday-head">
        <h1 id="cday-h" tabIndex={-1}>{script.title || "Untitled"}</h1>
        {goal.text && <p className="cday-goal">{goal.text}</p>}
        {goal.links.map((u) => <a key={u} className="cx-btn cx-btn--ghost cx-btn--sm" href={u} target="_blank" rel="noreferrer">Watch the example<span className="cday-sr"> (opens a new tab)</span></a>)}
        {facts.length > 0 && <dl className="cday-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      </header>

      {edit ? (
        <ChangeForm {...{ script, lines, call, drafts, onNewer }} onCancel={() => { delete drafts.current[script.id]; setEdit(false); }} onDone={onDone} />
      ) : (
        <>
          {body.needs.length > 0 && <section className="cday-needs"><h2>Have ready</h2><ul>{body.needs.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
          {blanks && <p className="cday-dim">The <span className="cday-blank">gold parts</span> are yours to fill in.</p>}
          {lines.length ? <ScriptWords lines={lines} photos={body.style === "photos" || script.kind === "photos"} /> : <p className="cday-dim">Brandon is still writing this one. Check back soon.</p>}
          {lines.some((l) => l.type === "say" || l.type === "own") && !locked && <button ref={promptBtn} type="button" className="cx-btn cx-btn--ghost cday-practice" onClick={() => setPrompting(true)}>▶ Practice it out loud</button>}
          {prompting && <Teleprompter simple title={script.title || "Script"} items={promptItems(script.kind, body)} onClose={() => { setPrompting(false); setTimeout(() => promptBtn.current?.focus(), 0); }} />}
          {notes.length > 0 && (
            <section className="cday-thread" aria-labelledby="cday-thread-h">
              <h2 id="cday-thread-h">You and Brandon</h2>
              <ul>{notes.map((t, i) => <li key={i} className={"is-" + t.who}><strong>{t.who === "brandon" ? "Brandon" : "You"}</strong> <time dateTime={t.at}>{noteDay(t.at)}</time><p>{t.text}</p>{t.ok && <small>✓ Brandon said OK</small>}</li>)}</ul>
            </section>
          )}
          {(onPrev || onNext) && <nav className="cday-pn" aria-label="Other scripts">{onPrev ? <button type="button" className="cday-link" onClick={onPrev}>← Previous</button> : <span />}{onNext && <button type="button" className="cday-link" onClick={onNext}>Next →</button>}</nav>}
          {!locked && lines.length > 0 && (
            <div className="cday-foot">
              {error && <p className="cx-error" role="alert">{error}</p>}
              {st === "good" && <p className="cday-ok">✓ You said this one looks good.</p>}
              {st === "sent" && <p className="cday-ok">Brandon has your note.</p>}
              <div className="cday-btns">
                <button type="button" className="cx-btn cx-btn--ghost" onClick={() => { setError(""); setEdit(true); }}>Change something</button>
                {st === "good"
                  ? <button type="button" className="cx-btn cx-btn--light" onClick={onNext || onClose}>{onNext ? "Next script" : "All scripts"}</button>
                  : <button type="button" className="cx-btn cx-btn--light" onClick={good} disabled={busy}>{busy ? "Saving…" : "Looks good"}</button>}
              </div>
            </div>
          )}
        </>
      )}
    </article>
  );
}

// "Change something": the words, one box per line, and one box for anything
// else. One button sends both. The server keeps the old version (route.js).
function ChangeForm({ script, lines, call, drafts, onCancel, onDone, onNewer }) {
  // What each line said when they started, so only what they touched is sent.
  const [start] = useState(() => drafts.current[script.id]?.start || lines.filter((l) => l.path).map((l) => ({ path: l.path, own: l.type === "own", hint: l.text, raw: wordsAt(cleanBody(script.body), l.path), text: l.type === "own" ? "" : stripEmph(l.text) })));
  const [text, setText] = useState(() => drafts.current[script.id]?.text || start.map((l) => l.text));
  const [note, setNote] = useState(() => drafts.current[script.id]?.note || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const top = useRef(null);
  useEffect(() => { top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: "center" }); }, []);
  const changed = start.map((l, i) => ({ ...l, now: text[i].trim() })).filter((l) => l.now !== l.text.trim());
  const dirty = changed.length > 0 || Boolean(note.trim());
  useEffect(() => { if (dirty) drafts.current[script.id] = { start, text, note }; else delete drafts.current[script.id]; }, [dirty, start, text, note, drafts, script.id]);

  // Save on top of `s`. If Brandon saved a moment ago, put their words on his
  // newest copy, as long as he did not touch the same lines.
  async function saveWords(s, again = true) {
    let body = cleanBody(s.body);
    if (changed.some((l) => wordsAt(body, l.path) !== l.raw)) {
      const e = new Error("Brandon changed the same words a moment ago, so yours are in the note below. Tap Send to Brandon.");
      e.clash = true; e.script = s; throw e;
    }
    for (const l of changed) body = setWords(body, l.path, l.now);
    try { return (await call({ action: "script-save", scriptId: s.id, rev: s.rev, patch: { body }, good: !note.trim() })).script; }
    catch (e) { if (e.status === 409 && e.script && again) return saveWords(e.script, false); throw e; }
  }
  async function send(e) {
    e.preventDefault();
    if (!dirty) { setError("Change some words above, or write Brandon a note."); return; }
    setBusy(true); setError("");
    let saved = null;
    try {
      if (changed.length) saved = await saveWords(script);
      if (note.trim()) { const r = await call({ action: "script-note", scriptId: script.id, text: note }); saved = { ...(saved || { id: script.id }), thread: r.thread }; }
      delete drafts.current[script.id];
      onDone(saved, changed.length ? "Your words are saved, and Brandon sees them." : "Brandon has your note.");
    } catch (err) {
      if (err.clash) {
        setNote((v) => [v.trim(), ...changed.map((l) => `I'd say: "${l.now}"`)].filter(Boolean).join("\n"));
        setText(start.map((l) => l.text)); onNewer(err.script);
      } else if (saved) { setText(start.map((l) => l.text)); onNewer(saved); }
      setError(saved && !err.clash ? `Your words are saved, but the note did not go. ${err.message}` : err.message); setBusy(false);
    }
  }
  return (
    <form className="cday-form cday-change" onSubmit={send}>
      <h2 ref={top} tabIndex={-1}>{start.length ? "Say it your way" : "What would you change?"}</h2>
      {start.length > 0 && <p className="cday-dim">Type right over the words. Nothing gets lost: Brandon keeps the first version.</p>}
      {start.map((l, i) => (
        <div key={i}>
          <label htmlFor={"cl-" + i}>{l.own ? `In your own words: ${l.hint}` : `Line ${i + 1}`}</label>
          <Box id={"cl-" + i} value={text[i]} onChange={(v) => setText((t) => t.map((x, k) => (k === i ? v : x)))} placeholder={l.own ? "Write it here, or just say it on the day" : ""} />
        </div>
      ))}
      <div>
        <label htmlFor="cl-note">{start.length ? "Anything else for Brandon?" : "Tell Brandon"}</label>
        <Box id="cl-note" value={note} onChange={setNote} rows={3} max={2000} placeholder="A different idea, a shot to add, a question" />
      </div>
      <div className="cday-foot">
        {error && <p className="cx-error" role="alert">{error}</p>}
        <div className="cday-btns"><button type="button" className="cx-btn cx-btn--ghost" onClick={onCancel} disabled={busy}>Cancel</button><button type="submit" className="cx-btn cx-btn--light" disabled={busy}>{busy ? "Sending…" : "Send to Brandon"}</button></div>
      </div>
    </form>
  );
}
