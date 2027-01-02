"use client";

// A whole project on one page you just type on (2027-01-02). Brandon: "make
// the edit mode just as easy as it is in Google Drive, so we never have to use
// it again… why do I not like using it on Roth Media? I think it's not as
// simple?" It wasn't: each script was folded shut, opened one at a time, with
// its own boxes and buttons, and there was no undo.
//
// Here every script is open, one after the other, like a Google Doc. Click any
// words and type. Enter makes the next line, Tab goes across, Backspace on an
// empty line takes it away, Cmd/Ctrl+Z undoes anything. It saves itself, keeps
// unsaved words on the device, and puts two people's changes together when they
// are in different places (lib/day-doc.js merge3).
//
// Filming, sending and prep stay on the project page (components/ShootDay.js).
// One script's versions, notes and Claude open from its ⋯ menu.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Grow, RichLine, domToParts, markWords } from "./ScriptCards";
import Teleprompter, { promptItems } from "./Teleprompter";
import { KIND_LABEL, SEE_TAGS, STATUSES, blankQuestion, cleanBody, linksIn, toTchart } from "../lib/scripts";
import { docOf, flatLines, insertAfter, merge3, moveLine, newLine, patchOf, removeLine, rowsFromCells, rowsFromText, sameDoc, setLine, withRoom } from "../lib/day-doc";
import { partsToMarks, stripEmph } from "../lib/emphasis";
import { filmOrder } from "../lib/shots";
import { notesOf } from "../lib/client-script";

const ScriptEditor = dynamic(() => import("./ShootDay").then((m) => m.ScriptEditor), { ssr: false, loading: () => <p className="gcard-meta">Opening…</p> });

async function api(payload, opts = {}) {
  const res = await fetch("/api/days", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), ...opts });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(json.error || `Request failed (${res.status})`); e.status = res.status; e.script = json.script; throw e; }
  return json;
}

const DAY = "day";
const DAY_FIELDS = ["title", "date", "start_time", "end_time", "location", "notes"];
const hm = (t) => String(t || "").slice(0, 5);
const dayOf = (d) => ({ title: d.title || "", date: d.date || "", start_time: hm(d.start_time), end_time: hm(d.end_time), location: d.location || "", notes: d.notes || "" });
const mins = (t) => (/^\d{2}:\d{2}$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
const clock = (n) => { const m = Math.max(0, Math.min(n, 23 * 60 + 59)); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

// The small facts of a script. Written ones always show; the rest are in "+ Add".
const ABOVE = [["goal", "What it’s for"], ["on_camera", "On camera"], ["where", "Where"], ["length", "Length"], ["needs", "Have ready", true], ["hook", "Opener"]];
const BELOW = [["cta", "Closer"], ["broll", "Extra shots", true], ["caption", "Caption"], ["notes", "Notes"]];
const has = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(String(v || "").trim()));
const TAG_WORD = { talent: "On camera", broll: "B-roll", text: "Words on screen", place: "Place", thing: "Thing" };

export default function DayDoc({ initial, aiReady = false, backHref, printHref }) {
  const dayId = initial.id;
  const client = (initial.client?.name || "").trim().split(/\s+/)[0] || "the owner";
  const who = (w) => (w === "brandon" ? "Brandon" : client);

  // docs = what is on the page. `srv` = the last copy the server gave us.
  const [docs, setDocs] = useState(() => Object.fromEntries([[DAY, dayOf(initial)], ...(initial.scripts || []).map((s) => [s.id, docOf(s)])]));
  const live = useRef(docs); // always the newest, for timers and key presses
  const srv = useRef(Object.fromEntries((initial.scripts || []).map((s) => [s.id, s])));
  const base = useRef({ ...docs }); // each as last saved: what "changed" is measured from
  const [threads, setThreads] = useState(() => Object.fromEntries((initial.scripts || []).map((s) => [s.id, notesOf(s)])));
  // The order they are filmed in, set when the page opens and when a script is
  // moved: never while typing, so a script can't jump away from under you.
  const [order, setOrder] = useState(() => filmOrder(initial, initial.scripts || []).order.map((s) => s.id));
  const orderRef = useRef(order); orderRef.current = order;

  const [state, setState] = useState("saved"); // saved | saving | waiting | stuck
  const [problem, setProblem] = useState("");
  const [clash, setClash] = useState({}); // id → their copy, when both changed the same words
  const clashRef = useRef(clash); clashRef.current = clash;
  const [full, setFull] = useState(null); // the script open with all its tools
  const fullRef = useRef(full); fullRef.current = full;
  const [fullBump, setFullBump] = useState(0);
  const [prompting, setPrompting] = useState(null);
  const [shownFields, setShownFields] = useState({}); // "id:field" opened from "+ Add"
  const [armed, setArmed] = useState("");
  const [look, setLook] = useState("dark");
  const page = useRef(null);
  const focusNext = useRef(null); // { sel, end } put the cursor here once it exists

  const put = (id, doc) => { live.current = { ...live.current, [id]: doc }; setDocs(live.current); };
  const changed = (id) => live.current[id] && base.current[id] && (id === DAY ? JSON.stringify(live.current[id]) !== JSON.stringify(base.current[id]) : !sameDoc(live.current[id], base.current[id]));
  const unsaved = () => Object.keys(live.current).filter(changed);

  // ---- saving ----
  const store = "rm_doc_unsaved_" + dayId;
  const keep = () => {
    try {
      const ids = unsaved();
      if (ids.length) localStorage.setItem(store, JSON.stringify({ at: Date.now(), list: ids.map((id) => [id, live.current[id], base.current[id]]) })); else localStorage.removeItem(store);
    } catch { /* private tab or full */ }
  };
  const busy = useRef(false);
  const timer = useRef(null);
  const again = useRef(null);
  const refused = useRef(new Set()); // ids the server said no to, until they change again

  // The server's newer copy of a script this page has changes in.
  const join = (id, fresh) => {
    const theirs = docOf(fresh, base.current[id]);
    const r = merge3(base.current[id], live.current[id], theirs);
    srv.current[id] = fresh;
    if (r.clash) { setClash((c) => ({ ...c, [id]: fresh })); clashRef.current = { ...clashRef.current, [id]: fresh }; return; }
    base.current[id] = theirs;
    forget(id);
    put(id, r.doc);
  };
  const saveOne = async (id, opts) => {
    const sent = live.current[id];
    if (id === DAY) {
      const patch = Object.fromEntries(DAY_FIELDS.filter((f) => sent[f] !== base.current[DAY][f]).map((f) => [f, sent[f]]));
      await api({ action: "day-update", dayId, patch }, opts);
      base.current[DAY] = sent;
      return;
    }
    try {
      const r = await api({ action: "script-save", dayId, scriptId: id, rev: srv.current[id].rev, patch: patchOf(sent) }, opts);
      srv.current[id] = r.script;
      base.current[id] = sent;
    } catch (e) {
      if (e.status === 409 && e.script) join(id, e.script); else throw e;
    }
  };
  const flush = useCallback(async (opts) => {
    clearTimeout(timer.current); clearTimeout(again.current);
    if (busy.current) return;
    busy.current = true;
    let failed = false;
    for (;;) {
      const id = unsaved().find((x) => !clashRef.current[x] && !refused.current.has(x));
      if (!id) break;
      setState("saving");
      try { await saveOne(id, opts); setProblem(""); }
      catch (e) {
        // No signal, signed out or the server is down: the words wait here and
        // are tried again. A plain "no" is shown, and tried when they change.
        const no = e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status);
        setProblem(e.status === 401 ? "You are signed out. Sign in again in another tab. Your words are kept here." : no ? e.message : "");
        if (no) { refused.current.add(id); continue; }
        failed = true;
        break;
      }
    }
    busy.current = false;
    keep();
    const left = unsaved().length > 0;
    setState(!left ? "saved" : failed ? "waiting" : "stuck");
    if (failed) again.current = setTimeout(() => flush(), 5000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayId]);

  // ---- changing, and undo ----
  const past = useRef([]), future = useRef([]);
  const [steps, setSteps] = useState([0, 0]);
  const count = () => setSteps([past.current.length, future.current.length]);
  const forget = (id) => { past.current = past.current.filter((x) => x.id !== id); future.current = future.current.filter((x) => x.id !== id); count(); };
  const touched = (id) => {
    refused.current.delete(id);
    setState((s) => (s === "waiting" ? s : "saving"));
    keep();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flush(), 800);
  };
  // `field` groups typing in one box into one undo step; leave it out for a
  // change that is a step of its own (a new line, a move).
  const edit = (id, fn, field = "") => {
    const before = live.current[id], after = fn(before);
    if (after === before) return;
    const last = past.current[past.current.length - 1], t = Date.now();
    if (field && last && last.id === id && last.field === field && t - last.t < 1500 && !future.current.length) { last.after = after; last.t = t; }
    else past.current = [...past.current, { id, before, after, field, t }].slice(-300);
    future.current = [];
    count();
    put(id, after);
    touched(id);
  };
  const step = (from, to, side) => {
    const x = from.current.pop();
    if (!x) return;
    to.current.push(x);
    put(x.id, x[side]);
    count();
    touched(x.id);
    const el = document.getElementById(x.id === DAY ? "doc-top" : "scr-" + x.id);
    if (el) { const b = el.getBoundingClientRect(); if (b.bottom < 90 || b.top > window.innerHeight - 40) el.scrollIntoView({ block: "start" }); }
  };
  const undo = () => step(past, future, "before");
  const redo = () => step(future, past, "after");
  const setBody = (id, k, v, field = k) => edit(id, (d) => ({ ...d, body: { ...d.body, [k]: v } }), field);

  // ---- the other person ----
  const takeDay = (d) => {
    if (!changed(DAY)) { const next = dayOf(d); if (JSON.stringify(next) !== JSON.stringify(live.current[DAY])) { forget(DAY); put(DAY, next); } base.current[DAY] = live.current[DAY]; }
    const ids = d.scripts.map((s) => s.id);
    for (const s of d.scripts) {
      const mine = srv.current[s.id];
      if (!mine) { srv.current[s.id] = s; base.current[s.id] = docOf(s); put(s.id, base.current[s.id]); }
      else if (s.rev > mine.rev && !clashRef.current[s.id] && fullRef.current !== s.id) {
        if (changed(s.id)) { join(s.id, s); touched(s.id); }
        else {
          const next = docOf(s, live.current[s.id]);
          if (!sameDoc(next, live.current[s.id])) { forget(s.id); put(s.id, next); }
          srv.current[s.id] = s; base.current[s.id] = live.current[s.id];
        }
      }
    }
    setThreads(Object.fromEntries(d.scripts.map((s) => [s.id, notesOf(s)])));
    // Gone from the day: taken off here too, unless there are words in it that
    // never got saved.
    const here = orderRef.current.filter((id) => ids.includes(id) || changed(id));
    const fresh = ids.filter((id) => !orderRef.current.includes(id));
    if (here.length !== orderRef.current.length || fresh.length) setOrder([...here, ...fresh]);
  };
  const edits = useRef(0); // adding, moving or removing: a load already on its way is old
  const reload = async () => {
    if (busy.current) return;
    const from = edits.current;
    try { const r = await api({ action: "load", dayId }); if (from === edits.current && !busy.current) takeDay(r.day); } catch { /* next time */ }
  };

  useEffect(() => {
    try { const l = JSON.parse(localStorage.getItem("rm-admin-look-2") || "null"); if (l?.mode === "light") setLook("light"); } catch { /* dark */ }
    // Words from last time that never landed.
    try {
      const was = JSON.parse(localStorage.getItem(store) || "null");
      if (was && Date.now() - was.at < 7 * 24 * 3600 * 1000) for (const [id, doc, from] of was.list) {
        if (!live.current[id]) continue;
        if (id === DAY) { const now = base.current[DAY]; put(DAY, Object.fromEntries(DAY_FIELDS.map((f) => [f, doc[f] !== from[f] ? doc[f] : now[f]]))); continue; }
        // Fresh names for the lines: the saved ones could repeat ones on the page.
        const mine = docOf(doc), started = docOf(from);
        const theirs = base.current[id];
        if (sameDoc(started, theirs)) put(id, mine);
        else { const r = merge3(started, mine, theirs); put(id, r.doc); if (r.clash) { clashRef.current = { ...clashRef.current, [id]: srv.current[id] }; setClash(clashRef.current); } }
      }
      if (unsaved().length) touched(DAY);
    } catch { /* nothing usable */ }
    const poll = setInterval(() => { if (document.visibilityState === "visible") reload(); }, 20000);
    const online = () => { if (unsaved().length) flush(); };
    const vis = () => { if (document.visibilityState === "hidden") { if (unsaved().length) flush({ keepalive: true }).catch(() => {}); } else reload(); };
    const leaving = (e) => { if (unsaved().length) { flush({ keepalive: true }); e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", leaving);
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(poll); clearTimeout(timer.current); clearTimeout(again.current); window.removeEventListener("online", online); window.removeEventListener("beforeunload", leaving); document.removeEventListener("visibilitychange", vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A link to one script (#scr-<id>) or one line of it (#line-<id>-<scene>-<line>).
  useEffect(() => {
    const go = () => {
      const h = window.location.hash;
      const line = /^#line-([0-9a-f-]{36})-(\d+)-(\d+)$/i.exec(h);
      const id = line ? line[1] : h.startsWith("#scr-") ? h.slice(5) : "";
      const el = id && document.getElementById("scr-" + id);
      if (!el) return;
      const row = line && el.querySelector(`[data-at="${line[2]}:${line[3]}"]`);
      (row || el).scrollIntoView({ block: row ? "center" : "start" });
      if (row) { row.classList.add("is-landed"); setTimeout(() => row.classList.remove("is-landed"), 2600); }
      if (!row && !live.current[id]?.title) el.querySelector(".ddoc-stitle")?.focus();
    };
    const t = setTimeout(go, 80);
    window.addEventListener("hashchange", go);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", go); };
  }, []);

  // Put the cursor where it belongs, as soon as that box is on the page.
  useLayoutEffect(() => {
    const f = focusNext.current;
    const el = f && page.current?.querySelector(f.sel);
    if (!el) return;
    focusNext.current = null;
    el.focus();
    if (el.isContentEditable) { const r = document.createRange(); r.selectNodeContents(el); r.collapse(!f.end); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); if (f.at) caretTo(el, f.at); }
    else { const n = f.at ?? (f.end ? el.value.length : 0); el.setSelectionRange?.(n, n); }
  });
  const aim = (k, field, where = {}) => { focusNext.current = { sel: `[data-line="${k}"] [data-cell="${field}"] ${field === "say" ? ".tcs-rich" : "textarea"}`, ...where }; };

  const onKeys = (e) => {
    if (full || prompting || !(e.metaKey || e.ctrlKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (k === "y" && !e.metaKey) { e.preventDefault(); redo(); }
    else if (k === "s") { e.preventDefault(); flush(); }
  };
  useEffect(() => { window.addEventListener("keydown", onKeys); return () => window.removeEventListener("keydown", onKeys); });
  // The phone's own undo (a shake, the keyboard's arrow) would fight this one.
  useEffect(() => {
    const el = page.current;
    const h = (e) => { if (full) return; if (e.inputType === "historyUndo") { e.preventDefault(); undo(); } else if (e.inputType === "historyRedo") { e.preventDefault(); redo(); } };
    el.addEventListener("beforeinput", h);
    return () => el.removeEventListener("beforeinput", h);
  });

  // ---- whole scripts ----
  const act = async (fn) => { edits.current++; try { setProblem(""); await fn(); } catch (e) { setProblem(e.message || String(e)); reload(); } finally { edits.current++; } };
  const takeNew = (s, after = null) => {
    srv.current[s.id] = s; base.current[s.id] = docOf(s); put(s.id, base.current[s.id]);
    setOrder((o) => { const i = after ? o.indexOf(after) + 1 : o.length; return [...o.slice(0, i), s.id, ...o.slice(i)]; });
  };
  const addScript = () => act(async () => {
    const r = await api({ action: "script-add", dayId, kind: "tchart" });
    takeNew(r.script);
    focusNext.current = { sel: `#scr-${r.script.id} .ddoc-stitle`, end: true };
  });
  const copyScript = (id) => act(async () => {
    await flush();
    const r = await api({ action: "script-duplicate", dayId, scriptId: id });
    takeNew(r.script, id);
    const ids = orderRef.current.filter((x) => x !== r.script.id);
    ids.splice(ids.indexOf(id) + 1, 0, r.script.id);
    await api({ action: "script-order", dayId, order: ids });
    setTimeout(() => document.getElementById("scr-" + r.script.id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  });
  const moveScript = (id, d) => act(async () => {
    const ids = [...orderRef.current], i = ids.indexOf(id), j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setOrder(ids);
    setTimeout(() => document.getElementById("scr-" + id)?.scrollIntoView({ block: "start" }), 30);
    await api({ action: "script-order", dayId, order: ids });
  });
  const removeScript = (id) => {
    if (armed !== id) { setArmed(id); setTimeout(() => setArmed((a) => (a === id ? "" : a)), 4000); return; }
    setArmed("");
    act(async () => {
      await api({ action: "script-delete", dayId, scriptId: id });
      setOrder((o) => o.filter((x) => x !== id));
      const { [id]: gone, ...rest } = live.current; // eslint-disable-line no-unused-vars
      live.current = rest; setDocs(rest); delete base.current[id]; delete srv.current[id];
      forget(id); keep();
    });
  };
  // Versions, notes, Claude: the script's own card. What is typed here is
  // saved first, and whatever the card did comes back onto the page.
  const openFull = async (id, notes = false) => {
    await flush();
    if (changed(id)) { setProblem("This script is not saved yet. Try again in a moment."); return; }
    setFull(id);
    // The card loads the first time it is opened: wait for it, a few seconds at most.
    const go = (left) => { const el = document.getElementById((notes ? "notes-" : "scr-") + id); if (el && (notes || left < 40)) el.scrollIntoView({ block: notes ? "center" : "start" }); else if (left) setTimeout(() => go(left - 1), 100); };
    go(40);
  };
  const fromFull = (id) => (s, remount = false) => {
    srv.current[id] = s;
    const next = docOf(s, live.current[id]);
    forget(id); put(id, next); base.current[id] = next;
    setThreads((t) => ({ ...t, [id]: notesOf(s) }));
    if (remount) setFullBump((n) => n + 1);
  };
  const settle = (id, mine) => {
    const fresh = clashRef.current[id];
    const { [id]: gone, ...rest } = clashRef.current; // eslint-disable-line no-unused-vars
    clashRef.current = rest; setClash(rest);
    srv.current[id] = fresh;
    base.current[id] = docOf(fresh, live.current[id]);
    forget(id);
    if (!mine) put(id, base.current[id]);
    touched(id);
  };

  const day = docs[DAY];
  const shown = order.filter((id) => docs[id]);
  const mark = (cmd) => markWords(cmd, page.current);
  const keepSel = (e) => e.preventDefault(); // a tap on B or U must not drop the selection
  const setDayField = (k, v) => edit(DAY, (d) => {
    const next = { ...d, [k]: v };
    // Moving the start keeps the length of the day.
    if (k === "start_time" && mins(v) !== null && mins(d.start_time) !== null && mins(d.end_time) > mins(d.start_time)) next.end_time = clock(mins(v) + mins(d.end_time) - mins(d.start_time));
    return next;
  }, k);

  return (
    <div className={"admin-shell ddoc" + (look === "dark" ? " is-dark" : "")} ref={page}>
      <header className="ddoc-bar">
        <a className="ddoc-back" href={backHref} aria-label="Back to the project">← <span>Project</span></a>
        <span className={"ddoc-state is-" + state} role="status">{state === "saved" ? "Saved ✓" : state === "saving" ? "Saving…" : state === "waiting" ? "No connection. Your words are kept." : "Not saved"}</span>
        <span className="ddoc-tools">
          <button type="button" onMouseDown={keepSel} onClick={undo} disabled={!steps[0]} aria-label="Undo" title="Undo">↶</button>
          <button type="button" onMouseDown={keepSel} onClick={redo} disabled={!steps[1]} aria-label="Redo" title="Redo">↷</button>
          <i aria-hidden="true" />
          <button type="button" onMouseDown={keepSel} onClick={() => mark("bold")} aria-label="Bold" title="Bold: say it with weight"><b>B</b></button>
          <button type="button" onMouseDown={keepSel} onClick={() => mark("underline")} aria-label="Underline" title="Underline: lean on it"><u>U</u></button>
          <button type="button" className="is-red" onMouseDown={keepSel} onClick={() => mark("red")} aria-label="Red" title="Red">A</button>
          <button type="button" onMouseDown={keepSel} onClick={() => mark("pause")} aria-label="Pause: add three dots" title="Pause: adds three dots">…</button>
        </span>
        {printHref && <a className="ddoc-print" href={printHref} target="_blank" rel="noreferrer">Print</a>}
      </header>
      {problem && <p className="ddoc-problem" role="alert">{problem}</p>}

      <div className="ddoc-wrap">
        {shown.length > 1 && (
          <nav className="ddoc-side" aria-label="Scripts on this page">
            <ol>{shown.map((id, i) => <li key={id}><a href={"#scr-" + id} onClick={(e) => { e.preventDefault(); document.getElementById("scr-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><b>{i + 1}</b>{docs[id].title || "No name yet"}</a></li>)}</ol>
          </nav>
        )}
        <main id="main" className="ddoc-page">
          <section className="ddoc-top" id="doc-top">
            <p className="ddoc-client">{initial.client?.name || ""}</p>
            <Grow className="ddoc-title" rows={1} value={day.title} onChange={(v) => setDayField("title", v.replace(/\n/g, ""))} placeholder="Name this project" ariaLabel="Project name" maxLength={140} />
            <p className="ddoc-when">
              <DateBox type="date" value={day.date} onChange={(v) => setDayField("date", v)} label="Date" />
              <DateBox type="time" value={day.start_time} onChange={(v) => setDayField("start_time", v)} label="Start time" />
              <input type="text" value={day.location} onChange={(e) => setDayField("location", e.target.value)} placeholder="Where" aria-label="Where" maxLength={300} />
            </p>
            <Grow className="ddoc-daynotes" rows={1} value={day.notes} onChange={(v) => setDayField("notes", v)} placeholder="Notes for the day" ariaLabel="Notes for the day" maxLength={4000} />
          </section>

          {shown.map((id, i) => (
            <section key={id} id={"scr-" + id} className="ddoc-script">
              {full === id ? (
                <div className="sday is-bare ddoc-full">
                  <button type="button" className="abtn" onClick={() => setFull(null)}>← Back to the page</button>
                  <ScriptEditor key={id + ":" + fullBump} bare script={srv.current[id]} day={{ id: dayId }} role="brandon" who={who} aiReady={aiReady} onChange={fromFull(id)} onRemove={() => { if (armed === id) setFull(null); removeScript(id); }} removeArmed={armed === id} onDuplicate={() => { setFull(null); copyScript(id); }} onClose={() => setFull(null)} onError={(e) => setProblem(e.message || String(e))} onSay={() => setProblem("")} />
                </div>
              ) : (
                <Script
                  id={id} n={i + 1} doc={docs[id]} thread={threads[id] || []} client={client} first={i === 0} last={i === shown.length - 1}
                  clash={clash[id]} who={who} armed={armed === id} shownFields={shownFields}
                  onShow={(f) => { setShownFields((s) => ({ ...s, [`${id}:${f}`]: true })); focusNext.current = { sel: `#scr-${id} [data-field="${f}"] textarea`, end: true }; }}
                  edit={(fn, field) => edit(id, fn, field && `${field}`)} setBody={(k, v, f) => setBody(id, k, v, f)} aim={aim}
                  onMove={(d) => moveScript(id, d)} onCopy={() => copyScript(id)} onRemove={() => removeScript(id)} onFull={(notes) => openFull(id, notes)} onPrompt={() => setPrompting(id)} onSettle={(mine) => settle(id, mine)}
                />
              )}
            </section>
          ))}
          <button type="button" className="ddoc-addscript" onClick={addScript}>+ New script</button>
        </main>
      </div>
      {prompting && docs[prompting] && <Teleprompter title={docs[prompting].title || "Script"} items={promptItems(docs[prompting].kind, cleanBody(docs[prompting].body))} onClose={() => setPrompting(null)} />}
    </div>
  );
}

// A date or time. Kept to itself until it is whole, so typing a year never
// saves the year 0002.
function DateBox({ type, value, onChange, label }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const done = () => { if (v !== value && (!v || type === "time" || Number(v.slice(0, 4)) > 2000)) onChange(v); else if (v !== value) setV(value); };
  return <input type={type} value={v} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} aria-label={label} className={v ? "" : "is-empty"} />;
}

// ---- cursor helpers ----
const textBefore = (el) => { const s = window.getSelection(); if (!s.rangeCount) return 0; const r = s.getRangeAt(0).cloneRange(); r.setStart(el, 0); return r.toString().length; };
function caretTo(el, at) {
  let left = at;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) { if (left <= t.length) { const s = window.getSelection(); s.collapse(t, left); return; } left -= t.length; }
}
// Where the cursor is in a box: { at, len, any selected, one line tall }.
function caret(el) {
  const tall = el.clientHeight, lh = parseFloat(getComputedStyle(el).lineHeight) || 24, pad = parseFloat(getComputedStyle(el).paddingTop) * 2 || 0;
  const one = tall - pad < lh * 1.6;
  if (el.isContentEditable) { const s = window.getSelection(); return { at: textBefore(el), len: el.textContent.length, some: !s.isCollapsed, one }; }
  return { at: el.selectionStart, len: el.value.length, some: el.selectionStart !== el.selectionEnd, one };
}
// Cut marked words in two at a letter of the plain words, marks kept on both.
function splitParts(parts, at) {
  const a = [], b = [];
  let left = at;
  for (const p of parts) { if (left >= p.t.length) a.push(p); else if (left <= 0) b.push(p); else { a.push({ ...p, t: p.t.slice(0, left) }); b.push({ ...p, t: p.t.slice(left) }); } left -= p.t.length; }
  return [partsToMarks(a).trimEnd(), partsToMarks(b).trimStart()];
}

function Fact({ name, label, value, list = false, onChange }) {
  const text = list ? (value || []).join("\n") : value;
  return (
    <div className="ddoc-fact" data-field={name}>
      <span>{label}</span>
      <div><Grow rows={1} value={text} onChange={(v) => onChange(list ? v.split("\n") : v)} ariaLabel={label} />
        {name === "goal" && linksIn(text).map((u) => <a key={u} href={u} target="_blank" rel="noreferrer">Open the link ↗</a>)}</div>
    </div>
  );
}

function Script({ id, n, doc, thread, client, first, last, clash, who, armed, shownFields, onShow, edit, setBody, aim, onMove, onCopy, onRemove, onFull, onPrompt, onSettle }) {
  const b = doc.body;
  const lines = flatLines(doc);
  const list = useRef(null);
  const [drag, setDrag] = useState("");
  const older = doc.kind !== "tchart" || b.steps.length > 0;
  const note = thread[thread.length - 1];
  const waiting = note && note.who === "client" && !note.ok;
  const see = ([f]) => has(b[f]) || shownFields[`${id}:${f}`];
  const hidden = [...ABOVE, ...BELOW].filter((x) => !see(x));
  const wantsQs = b.questions.length > 0;

  // ---- keys inside a line ----
  const keys = (l, field) => (e) => {
    if (e.nativeEvent.isComposing) return;
    const el = e.currentTarget, i = lines.findIndex((x) => x._k === l._k);
    if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      const c = caret(el);
      if (c.some || c.at >= c.len || c.at === 0 && !c.len) { const next = newLine({ tag: "talent" }); aim(next._k, field); edit((d) => insertAfter(d, l._k, [next])); return; }
      // In the middle: the rest of the words go down to a new line, like a doc.
      const [a, z] = field === "say" ? splitParts(domToParts(el), c.at) : [l.see.slice(0, c.at).trimEnd(), l.see.slice(c.at).trimStart()];
      const next = newLine({ tag: l.tag, [field]: z });
      aim(next._k, field);
      edit((d) => insertAfter(setLine(d, l._k, { [field]: a }), l._k, [next]));
    } else if (e.key === "Backspace" && !e.metaKey && !e.ctrlKey) {
      const c = caret(el);
      if (c.some || c.at > 0) return;
      const before = lines[i - 1];
      if (!stripEmph(l.say).trim() && !l.see.trim()) {
        if (lines.length < 2) return;
        e.preventDefault();
        if (before) aim(before._k, field, { end: true }); else aim(lines[i + 1]._k, field);
        edit((d) => removeLine(d, l._k));
      } else if (before && !(field === "say" ? l.see : stripEmph(l.say)).trim()) {
        // Only this box has words: they join the line above.
        e.preventDefault();
        const up = before[field].trimEnd(), at = (field === "say" ? stripEmph(up) : up).length + (up ? 1 : 0);
        aim(before._k, field, at ? { end: true, at } : {});
        edit((d) => removeLine(setLine(d, before._k, { [field]: [up, l[field]].filter(Boolean).join(" ") }), l._k));
      }
    } else if (e.key === "Tab" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const to = e.shiftKey ? (field === "see" ? [l, "say"] : lines[i - 1] && [lines[i - 1], "see"]) : (field === "say" ? [l, "see"] : lines[i + 1] && [lines[i + 1], "say"]);
      if (!to) return; // the ends of the table: Tab leaves it as usual
      e.preventDefault();
      jump(to[0]._k, to[1], true);
    } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      const up = e.key === "ArrowUp";
      if (e.altKey) { e.preventDefault(); aim(l._k, field, { end: true }); edit((d) => moveLine(d, l._k, i + (up ? -1 : 1))); return; }
      const c = caret(el), to = lines[i + (up ? -1 : 1)];
      if (!to || !(c.one || (up ? c.at === 0 : c.at >= c.len))) return;
      e.preventDefault();
      jump(to._k, field, up);
    }
  };
  const jump = (k, field, end) => {
    const el = list.current?.querySelector(`[data-line="${k}"] [data-cell="${field}"] ${field === "say" ? ".tcs-rich" : "textarea"}`);
    if (!el) return;
    el.focus();
    if (el.isContentEditable) { const r = document.createRange(); r.selectNodeContents(el); r.collapse(!end); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }
    else { const at = end ? el.value.length : 0; el.setSelectionRange(at, at); }
  };
  // A table from a Google Doc or Sheet, or several lines of text, become lines.
  const paste = (l, field) => (e) => {
    const html = e.clipboardData.getData("text/html");
    let rows = [];
    if (/<tr[\s>]/i.test(html)) { const t = new DOMParser().parseFromString(html, "text/html"); rows = rowsFromCells([...t.querySelectorAll("tr")].map((r) => [...r.children].map((c) => c.textContent))); }
    if (!rows.length) { const plain = rowsFromText(e.clipboardData.getData("text/plain"), field); if (plain.length > 1) rows = plain; }
    if (!rows.length) return false;
    e.preventDefault();
    const fresh = rows.map((r) => newLine(r));
    const empty = !stripEmph(l.say).trim() && !l.see.trim();
    aim(fresh[fresh.length - 1]._k, field, { end: true });
    edit((d) => { const next = insertAfter(d, l._k, fresh); return empty ? removeLine(next, l._k) : next; });
    return true;
  };
  // Drag a line by its handle, with a mouse or a finger.
  const startDrag = (k) => (e) => {
    if (lines.length < 2) return;
    e.preventDefault();
    setDrag(k);
    const key = "drag" + Date.now();
    const move = (ev) => {
      const rows = [...list.current.querySelectorAll("[data-line]")];
      const from = rows.findIndex((r) => r.dataset.line === k);
      const mid = (r) => { const q = r.getBoundingClientRect(); return q.top + q.height / 2; };
      let to = from;
      while (to < rows.length - 1 && ev.clientY > mid(rows[to + 1])) to += 1;
      while (to > 0 && ev.clientY < mid(rows[to - 1])) to -= 1;
      if (to !== from) edit((d) => moveLine(d, k, to), key);
    };
    const up = () => { setDrag(""); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const fact = ([f, label, isList]) => see([f]) && <Fact key={f} name={f} label={label} list={isList} value={b[f]} onChange={(v) => setBody(f, v)} />;
  const shut = (e) => { const d = e.currentTarget.closest("details"); if (d) d.open = false; };
  const named = b.scenes.length > 1 || b.scenes.some((sc) => sc.label);
  let row = 0;

  return (
    <>
      <div className="ddoc-shead">
        <span className="ddoc-sn" aria-hidden="true">{n}</span>
        <Grow className="ddoc-stitle" rows={1} value={doc.title} onChange={(v) => edit((d) => ({ ...d, title: v.replace(/\n/g, "") }), "title")} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (lines[0]) jump(lines[0]._k, "say", true); } }} placeholder="Name this script" ariaLabel={`Script ${n}: name`} maxLength={140} />
        <select className={"ddoc-status is-" + doc.status} value={doc.status} onChange={(e) => edit((d) => ({ ...d, status: e.target.value }))} aria-label={`Script ${n}: status`}>
          {STATUSES.filter((s) => s.id !== "delivered" || doc.status === "delivered").map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <Menu label={`More for script ${n}`} face="⋯">
          <button type="button" onClick={(e) => { shut(e); onPrompt(); }}>▶ Teleprompter</button>
          <button type="button" onClick={(e) => { shut(e); onFull(false); }}>Versions, notes and Claude</button>
          <button type="button" disabled={first} onClick={(e) => { shut(e); onMove(-1); }}>Move up</button>
          <button type="button" disabled={last} onClick={(e) => { shut(e); onMove(1); }}>Move down</button>
          <button type="button" onClick={(e) => { shut(e); onCopy(); }}>Make a copy</button>
          <button type="button" className="is-danger" onClick={onRemove}>{armed ? "Tap again to delete" : "Delete script"}</button>
        </Menu>
      </div>
      {clash && (
        <p className="ddoc-clash" role="alert"><strong>{who(clash.updated_by)} changed the same words while you were typing.</strong>{" "}
          <button type="button" onClick={() => onSettle(true)}>Keep mine</button> <button type="button" onClick={() => onSettle(false)}>Use theirs</button></p>
      )}
      {waiting && <button type="button" className="ddoc-note" onClick={() => onFull(true)}>💬 {client}: “{note.text}” <em>Open the note</em></button>}

      <div className="ddoc-facts">{ABOVE.map(fact)}</div>

      {older ? (
        <p className="ddoc-older">This is an older {KIND_LABEL[doc.kind]?.toLowerCase() || "script"}. <button type="button" onClick={() => edit((d) => ({ ...d, kind: "tchart", body: withRoom(docOf({ ...d, body: toTchart(d.kind, d.body) }).body) }))}>Make it a page you can type on</button></p>
      ) : (
        <div className={"ddoc-table" + (drag ? " is-dragging" : "")} ref={list}>
          <div className="ddoc-thead" aria-hidden="true"><span>Said</span><span>Seen</span></div>
          {b.scenes.map((sc, i) => (
            <div key={i}>
              {named && <input className="ddoc-scene" value={sc.label} onChange={(e) => edit((d) => ({ ...d, body: { ...d.body, scenes: d.body.scenes.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) } }), "scene" + i)} placeholder={`Part ${i + 1}`} aria-label={`Part ${i + 1}: name`} maxLength={120} />}
              {sc.lines.map((l, k) => {
                const num = ++row;
                return (
                  <div key={l._k} data-line={l._k} data-at={`${i}:${k}`} className={"ddoc-line" + (drag === l._k ? " is-drag" : "") + (l.done ? " is-done" : "")}>
                    <button type="button" tabIndex={-1} className="ddoc-grip" onPointerDown={startDrag(l._k)} aria-label={`Move line ${num}. Drag, or press Alt and an arrow key while typing in it.`} title="Drag to move">⋮⋮</button>
                    <div className="ddoc-say" data-cell="say">
                      <RichLine value={l.say} onChange={(v) => edit((d) => setLine(d, l._k, { say: v }), "say" + l._k)} placeholder="Said" ariaLabel={`Script ${n}, line ${num}: what's said`} onKeyDown={keys(l, "say")} onPasteRows={paste(l, "say")} />
                    </div>
                    <div className="ddoc-see" data-cell="see">
                      <Grow rows={1} value={l.see} onChange={(v) => edit((d) => setLine(d, l._k, { see: v }), "see" + l._k)} placeholder="Seen" ariaLabel={`Script ${n}, line ${num}: what's seen`} onKeyDown={keys(l, "see")} onPaste={paste(l, "see")} maxLength={800} />
                      <select tabIndex={-1} className={"ddoc-tag is-" + l.tag} value={l.tag} onChange={(e) => edit((d) => setLine(d, l._k, { tag: e.target.value }))} aria-label={`Script ${n}, line ${num}: how it's filmed`}>
                        {SEE_TAGS.filter((t) => ["talent", "broll", "text"].includes(t.id) || t.id === l.tag).map((t) => <option key={t.id} value={t.id}>{TAG_WORD[t.id]}</option>)}
                      </select>
                    </div>
                    <button type="button" tabIndex={-1} className="ddoc-x" onClick={() => edit((d) => removeLine(d, l._k))} aria-label={`Delete line ${num}`} title="Delete this line">×</button>
                  </div>
                );
              })}
            </div>
          ))}
          <div className="ddoc-under">
            <button type="button" onClick={() => { const next = newLine(); aim(next._k, "say"); edit((d) => insertAfter(d, lines[lines.length - 1]._k, [next])); }}>+ Line</button>
            {(hidden.length > 0 || !wantsQs) && (
              <Menu label={`Add to script ${n}`} face="+ Add">
                {hidden.map(([f, label]) => <button key={f} type="button" onClick={(e) => { shut(e); onShow(f); }}>{label}</button>)}
                {!wantsQs && <button type="button" onClick={(e) => { shut(e); setBody("questions", [blankQuestion()], ""); }}>Interview questions</button>}
              </Menu>
            )}
          </div>
        </div>
      )}

      {wantsQs && (
        <ol className="ddoc-qs" aria-label="Interview questions">
          {b.questions.map((q, i) => (
            <li key={i}>
              <Grow rows={1} value={q.q} onChange={(v) => setBody("questions", b.questions.map((x, j) => (j === i ? { ...x, q: v } : x)), "q" + i)} placeholder="Question" ariaLabel={`Script ${n}, question ${i + 1}`} onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); setBody("questions", [...b.questions.slice(0, i + 1), blankQuestion(), ...b.questions.slice(i + 1)], ""); const ol = e.currentTarget.closest("ol"); setTimeout(() => ol.children[i + 1]?.querySelector("textarea")?.focus(), 30); }
                if (e.key === "Backspace" && !q.q && !q.a) { e.preventDefault(); setBody("questions", b.questions.filter((_, j) => j !== i), ""); const ol = e.currentTarget.closest("ol"); setTimeout(() => ol?.children[Math.max(0, i - 1)]?.querySelector("textarea")?.focus(), 30); }
              }} />
              {q.a && <Grow className="ddoc-answer" rows={1} value={q.a} onChange={(v) => setBody("questions", b.questions.map((x, j) => (j === i ? { ...x, a: v } : x)), "a" + i)} ariaLabel={`Script ${n}, answer ${i + 1}`} />}
            </li>
          ))}
        </ol>
      )}
      <div className="ddoc-facts">{BELOW.map(fact)}</div>
    </>
  );
}

// A small menu that shuts when you tap anywhere else.
function Menu({ label, face, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const off = (e) => { if (ref.current?.open && !ref.current.contains(e.target)) ref.current.open = false; };
    const esc = (e) => { if (e.key === "Escape" && ref.current?.open) { ref.current.open = false; ref.current.querySelector("summary").focus(); } };
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc); };
  }, []);
  return <details className="ddoc-menu" ref={ref}><summary aria-label={label}>{face}</summary><div>{children}</div></details>;
}
