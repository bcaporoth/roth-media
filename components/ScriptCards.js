"use client";

// The two "card" kinds that live on a shoot day next to full scripts:
//
//   T-chart   — the one script format (2026-11-08). On top, the plan: what
//               kind of piece (its style), what it's for, the hook, who's on
//               camera, where, how long, what to have ready. Then scenes, each a
//               table of lines: what's SAID on the left, what's SEEN on the
//               right (tagged talent / place / thing / text on screen) and how
//               many seconds it gets. Optional interview questions. Then the
//               close: call to action, B-roll, caption, notes.
//   Questions — Brandon's own prompts for whoever is on camera, with room for
//               the answer or notes under each one.
//
// Both edit a slice of the script body (body.scenes / body.questions) through
// the same autosave as the rest of the script — ShootDay owns the body.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SEE_TAGS, SEE_LABEL, STYLES, NEEDS_LABEL, blankLine, blankScene, blankQuestion, sceneLines, tchartSecs, saysSame, linksIn } from "../lib/scripts";
import { confirmTap } from "../lib/confirm-tap";
import HookPicker from "./HookPicker";
import { emphParts, partsToMarks, EMPH_RED } from "../lib/emphasis";

export function Grow({ value, onChange, rows = 2, placeholder = "", className = "", ariaLabel = "", onKeyDown = undefined, ...rest }) {
  const ref = useRef(null);
  // Fit the box to its words, and again when the screen changes width (a phone turning).
  useEffect(() => {
    const fit = () => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; } };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [value]);
  return <textarea ref={ref} className={className} rows={rows} value={value || ""} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} placeholder={placeholder} aria-label={ariaLabel} {...rest} />;
}

// What's said, with real bold and underline while you type (lib/emphasis.js).
// The words are kept as marked text (**bold**, __underline__); this box shows
// them the way they will read. It is an editable div: the page is only
// rewritten when the words change from outside (a drag, a reload), so the
// cursor never jumps while typing.
const escHtml = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const marksToHtml = (text) => emphParts(text).map((p) => { let h = escHtml(p.t); if (p.u) h = `<u>${h}</u>`; if (p.r) h = `<font color="${EMPH_RED}">${h}</font>`; if (p.b) h = `<b>${h}</b>`; return h; }).join("");
// Red is read back from the colour the browser actually shows, so it does not
// matter which tag the browser used to make it (font, span…).
const RED_RGB = "rgb(255,77,77)";
const sameColor = (c) => String(c || "").replace(/\s/g, "").toLowerCase();
const domToMarks = (root) => partsToMarks(domToParts(root));
export function domToParts(root) {
  const parts = [];
  const visit = (node, b, u, r) => {
    node.childNodes.forEach((c) => {
      if (c.nodeType === 3) { const t = c.nodeValue.replace(/\u00a0/g, " ").replace(/\n/g, " "); if (t) parts.push({ t, b, u, r }); return; }
      if (c.nodeType !== 1 || c.tagName === "BR") return;
      const w = c.style?.fontWeight || "";
      const d = `${c.style?.textDecoration || ""} ${c.style?.textDecorationLine || ""}`;
      const nb = /^(B|STRONG)$/.test(c.tagName) || w === "bold" || Number(w) >= 600 ? true : w === "normal" || (Number(w) > 0 && Number(w) < 600) ? false : b;
      const nu = c.tagName === "U" || /underline/.test(d) ? true : u;
      const nr = c.isConnected ? sameColor(window.getComputedStyle(c).color) === RED_RGB : r;
      visit(c, nb, nu, nr);
    });
  };
  visit(root, false, false, false);
  return parts;
}
export function RichLine({ value, onChange, placeholder = "", ariaLabel = "", onKeyDown = undefined, onPasteRows = null }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && domToMarks(el) !== (value || "")) el.innerHTML = marksToHtml(value || "");
  }, [value]);
  const read = () => {
    const el = ref.current;
    if (!el) return;
    const v = domToMarks(el);
    if (!v && el.innerHTML) el.innerHTML = ""; // a leftover <br> would hide the hint
    onChange(v);
  };
  return (
    <div
      ref={ref}
      className="tcs-rich"
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={ariaLabel}
      data-ph={placeholder}
      onInput={read}
      onKeyDown={onKeyDown}
      onPaste={(e) => { if (onPasteRows?.(e)) return; e.preventDefault(); document.execCommand("insertText", false, (e.clipboardData.getData("text/plain") || "").replace(/\s*\n+\s*/g, " ")); }}
    />
  );
}

// Bold / underline the selected words in whichever Said box the cursor is in.
export function markWords(cmd, root) {
  const sel = window.getSelection();
  const node = sel?.anchorNode;
  const host = (node && (node.nodeType === 1 ? node : node.parentElement))?.closest?.(".tcs-rich");
  if (!host || !root?.contains(host)) return;
  if (cmd === "red") {
    // Red on, or back to the box's own colour if the selection is red already.
    const isRed = sameColor(document.queryCommandValue("foreColor")) === RED_RGB;
    document.execCommand("styleWithCSS", false, false);
    document.execCommand("foreColor", false, isRed ? window.getComputedStyle(host).color : EMPH_RED);
  } else if (cmd === "pause") {
    // 2026-12-02, Brandon: a button "up top with the bold, underline and
    // red" that drops in the dots. Three dots = a pause; they go in where
    // the cursor is (or over the selected words) as plain typed text.
    document.execCommand("insertText", false, "... ");
  } else document.execCommand(cmd);
  host.dispatchEvent(new Event("input", { bubbles: true }));
}

// ---------- T-chart ----------
// Placeholders that fit the piece.
const HOOK_PH = { recipe: "First thing on screen: the finished dish, or the one line that makes them stay", photos: "The hero shot — the one picture this set is built around", questions: "The opening question, or the line you start the interview with" };
const NEEDS_PH = { recipe: "One per line, with amounts:\n2 cups gluten-free flour blend\n1 tsp xanthan gum\nOven at 375°F", photos: "One per line: props, products, people, outfits", questions: "One per line: a quiet room, a lav mic, water, the notes they want in front of them" };
function PlanField({ label, value, onChange, rows = 1, placeholder = "", wide = false }) {
  return (
    <label className={"scr-field" + (wide ? " wide" : "")}>
      <span>{label}</span>
      <Grow value={value} onChange={onChange} rows={rows} placeholder={placeholder} ariaLabel={label} />
    </label>
  );
}

export function TChartEditor({ body, setBody, onPrompt, extra = null, simple = false, hooks = false }) {
  const set = (k, v) => setBody((b) => ({ ...b, [k]: v }));
  const style = body.style || "";
  const secsTotal = tchartSecs(body);
  // The one fold: closed when the card opens, so the script is what you see.
  const [restOpen] = useState(false);
  const restFilled = [body.goal && "what it's for", body.on_camera && "who", body.where && "where", body.length && "length", body.needs?.length && "what to have ready", body.notes && "notes", body.broll?.length && "B-roll", body.caption && "caption", (body.questions || []).length && "interview questions"].filter(Boolean);
  const [askOpen, setAskOpen] = useState(() => (body.questions || []).length > 0 || style === "questions");
  const [filter, setFilter] = useState(""); // "" | talent | place | thing
  // Simple card: which sentence is being dragged (its place in the list), and the list itself.
  const [dragAt, setDragAt] = useState(-1);
  const dragRef = useRef(-1);
  const listRef = useRef(null);
  // Which sentence box to put the cursor in once it exists. Done right as the
  // new box lands on the page, so the very next key typed goes into it.
  const focusRef = useRef(-1);
  useLayoutEffect(() => {
    if (focusRef.current < 0) return;
    const el = listRef.current?.children[focusRef.current]?.querySelector(".tcs-rich");
    if (el) { el.focus(); focusRef.current = -1; }
  });
  const scenes = body.scenes || [];
  const all = sceneLines(body);
  const counts = Object.fromEntries(SEE_TAGS.map((t) => [t.id, all.filter((l) => l.tag === t.id).length]));

  // Said-twice checks, so the card can tell him it is fine (read once).
  const spokenLines = all.filter((l) => (l.say || "").trim());
  const hookTwice = spokenLines.length > 0 && saysSame(body.hook, spokenLines[0].say);
  const ctaTwice = spokenLines.length > 0 && saysSame(body.cta, spokenLines[spokenLines.length - 1].say);

  const setScenes = (fn) => setBody((b) => ({ ...b, scenes: fn(b.scenes || []) }));
  const setScene = (i, patch) => setScenes((sc) => sc.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const addScene = (i) => setScenes((sc) => { const out = [...sc]; out.splice(i + 1, 0, blankScene()); return out; });
  const delScene = (i) => setScenes((sc) => sc.filter((_, j) => j !== i));
  const moveScene = (i, d) => setScenes((sc) => { const j = i + d; if (j < 0 || j >= sc.length) return sc; const out = [...sc]; [out[i], out[j]] = [out[j], out[i]]; return out; });
  const setLine = (i, k, patch) => setScene(i, { lines: scenes[i].lines.map((l, m) => (m === k ? { ...l, ...patch } : l)) });
  const addLine = (i, k) => setScene(i, { lines: (() => { const out = [...scenes[i].lines]; out.splice(k + 1, 0, blankLine()); return out; })() });
  const delLine = (i, k) => setScene(i, { lines: scenes[i].lines.filter((_, m) => m !== k) });
  const moveLine = (i, k, d) => setScene(i, { lines: (() => { const m = k + d; const out = [...scenes[i].lines]; if (m < 0 || m >= out.length) return out; [out[k], out[m]] = [out[m], out[k]]; return out; })() });

  // The simple card (2026-11-30). Brandon: "there are just so many words, just
  // too much… I just need to be able to let things flow organically." Then:
  // "when i took my main media course he was very specific about everything
  // being numbered. in fact lets skip the opener and closer and just allow the
  // flow to be writing out a sentence and then when we want another sentence
  // we add it. its then seen as a movable piece i can drag or edit wherever. i
  // can also have the ability to say if its going to be covered with broll or
  // if the talents on camera."
  //
  // So: numbered sentences, one box each. Add one, drag it anywhere, switch it
  // between On camera and B-roll. Nothing to read. Same data as the full card:
  // a sentence is a line's `say`, the switch is its `tag` (talent | broll).
  // Scene labels, what's-seen notes and seconds are kept, not shown (a line's
  // what's-seen note shows small under it). There is no opener or closer to
  // fill in; an older script that already has those words still shows them.
  if (simple) {
    const flat = scenes.flatMap((sc, i) => sc.lines.map((l, k) => ({ l, i, k })));
    const shownLines = flat.length ? flat : [{ l: blankLine(), i: -1, k: 0 }];
    const type = (i, k, v) => (i < 0 ? setScenes(() => [{ label: "", lines: [{ ...blankLine(), say: v }] }]) : setLine(i, k, { say: v }));
    const focusLine = (n) => { focusRef.current = n; };
    // A new sentence right after sentence n (or at the end), and the cursor goes into it.
    const addAfter = (n) => {
      if (!scenes.length) { setScenes(() => [{ label: "", lines: [blankLine(), blankLine()] }]); focusLine(1); return; }
      const at = flat[Math.min(n, flat.length - 1)];
      addLine(at.i, at.k);
      focusLine(Math.min(n, flat.length - 1) + 1);
    };
    const removeLine = (i, k) => setScenes((sc) => sc.map((x, j) => (j === i ? { ...x, lines: x.lines.filter((_, m) => m !== k) } : x)).filter((x) => x.lines.length > 0));
    // Move sentence `from` to place `to` in the one running list. Scenes keep their sizes and labels.
    const moveFlat = (from, to) => setScenes((sc) => {
      const sizes = sc.map((x) => x.lines.length);
      const allLines = sc.flatMap((x) => x.lines);
      if (from === to || from < 0 || to < 0 || from >= allLines.length || to >= allLines.length) return sc;
      const [it] = allLines.splice(from, 1);
      allLines.splice(to, 0, it);
      let at = 0;
      return sc.map((x, j) => { const lines = allLines.slice(at, at + sizes[j]); at += sizes[j]; return { ...x, lines }; });
    });
    // Drag by the handle, with a mouse or a finger. The sentence steps past a
    // neighbour once the pointer crosses that neighbour's middle.
    const startDrag = (n) => (e) => {
      if (flat.length < 2) return;
      e.preventDefault();
      dragRef.current = n;
      setDragAt(n);
      const onMove = (ev) => {
        const rows = [...(listRef.current?.children || [])];
        let cur = dragRef.current;
        const mid = (r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2; };
        let to = cur;
        while (to < rows.length - 1 && ev.clientY > mid(rows[to + 1])) to += 1;
        while (to > 0 && ev.clientY < mid(rows[to - 1])) to -= 1;
        if (to !== cur) { moveFlat(cur, to); dragRef.current = to; setDragAt(to); }
      };
      const onUp = () => { dragRef.current = -1; setDragAt(-1); window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp); };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };
    const nudge = (n, d) => { const to = n + d; if (to < 0 || to >= flat.length) return; moveFlat(n, to); setTimeout(() => listRef.current?.children[to]?.querySelector(".tcs-grip")?.focus(), 30); };
    const tagWord = (t) => (t === "broll" ? "B-roll" : t === "talent" ? "On camera" : SEE_LABEL[t] || "On camera");
    const mark = (cmd) => markWords(cmd, listRef.current);
    const keep = (e) => e.preventDefault(); // tapping B / U must not drop the selection
    const hasWords = flat.some(({ l }) => (l.say || "").trim());
    const hasOpener = Boolean((body.hook || "").trim());
    const hasCloser = Boolean((body.cta || "").trim());
    return (
      <div className="tc tc-simple">
        {/* 2026-12-02, Brandon: "allow a space inside of the script for me to
            place a link to the video and or just say what the content piece is
            for". One box; it is the card's `goal`, and a link typed in it
            becomes a button. */}
        <div className="tcs-edge tcs-for">
          <label><span>What this is for, or a video link</span><Grow value={body.goal} onChange={(v) => set("goal", v)} rows={1} ariaLabel="What this is for, or a link to the video" /></label>
          {linksIn(body.goal).map((u) => <a key={u} className="achip" href={u} target="_blank" rel="noreferrer">Open the link ↗</a>)}
        </div>
        {/* 2026-12-05: hook and closing-line starters (HookPicker). Brandon's card only (`hooks`).
            A picked line lands in the Opener / Closer box, which shows once it has words. */}
        {hooks && <HookPicker current={body.hook} onPick={(v) => set("hook", v)} />}
        {hasOpener && <label className="tcs-edge"><span>Opener</span><Grow value={body.hook} onChange={(v) => set("hook", v)} rows={1} ariaLabel="Opener" /></label>}
        {/* A T-chart, the way his media course taught it (2026-11-30, Brandon: "it was a T
            chart, and the T chart said what was going on, and then having the ability to
            click on the button"): what's said on the left; on the right what's going on,
            with the On camera / B-roll button. The right side is the line's `see`.
            2026-12-02, Brandon: "what's said makes sense on the left-hand side.
            What is seen makes sense on the right-hand side. The middle... doesn't
            really even have a place." So it is two equal columns now, Said and
            Seen, and the On camera / B-roll switch sits inside the Seen box. */}
        <div className="tcs-bar">
          <span className="tcs-marks" role="group" aria-label="Emphasis for the selected words, and a pause">
            <button type="button" className="tcs-mark" onMouseDown={keep} onClick={() => mark("bold")} aria-label="Bold" title="Bold: say it with weight"><b>B</b></button>
            <button type="button" className="tcs-mark" onMouseDown={keep} onClick={() => mark("underline")} aria-label="Underline" title="Underline: lean on it"><u>U</u></button>
            <button type="button" className="tcs-mark is-red" onMouseDown={keep} onClick={() => mark("red")} aria-label="Red" title="Red">A</button>
            <button type="button" className="tcs-mark is-pause" onMouseDown={keep} onClick={() => mark("pause")} aria-label="Pause: add three dots" title="Pause: adds three dots where your cursor is">…</button>
          </span>
          {onPrompt && <button type="button" className="achip tcs-prompt" onClick={onPrompt} disabled={!hasWords}>▶ Teleprompter</button>}
        </div>
        <div className="tcs-head" aria-hidden="true"><span>Said</span><span>Seen</span></div>
        <ol className={"tcs-lines" + (dragAt >= 0 ? " is-dragging" : "")} ref={listRef}>
          {shownLines.map(({ l, i, k }, n) => (
            <li key={n} data-line={i < 0 ? undefined : `${i}:${k}`} className={"tcs-line" + (dragAt === n ? " is-drag" : "")}>
              <button type="button" className="tcs-grip" onPointerDown={startDrag(n)} onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); nudge(n, -1); } else if (e.key === "ArrowDown") { e.preventDefault(); nudge(n, 1); } }} disabled={i < 0 || flat.length < 2} aria-label={`Move sentence ${n + 1}. Drag, or use the up and down arrow keys.`} title="Drag to move">⋮⋮</button>
              <span className="tcs-n" aria-hidden="true">{n + 1}</span>
              <div className="tcs-text">
                <RichLine value={l.say} onChange={(v) => type(i, k, v)} placeholder="Said" ariaLabel={`Sentence ${n + 1}: what's said`} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addAfter(n); } }} />
              </div>
              <div className="tcs-seen">
                <button type="button" className={"tcs-tag" + (l.tag === "broll" ? " is-broll" : "")} aria-pressed={l.tag === "broll"} onClick={() => (i < 0 ? setScenes(() => [{ label: "", lines: [{ ...blankLine(), tag: "broll" }] }]) : setLine(i, k, { tag: l.tag === "broll" ? "talent" : "broll" }))} aria-label={`Sentence ${n + 1} is ${tagWord(l.tag)}. Tap to switch.`}>{tagWord(l.tag)}</button>
                <Grow value={l.see} onChange={(v) => (i < 0 ? setScenes(() => [{ label: "", lines: [{ ...blankLine(), see: v }] }]) : setLine(i, k, { see: v }))} rows={1} placeholder="Seen" ariaLabel={`Sentence ${n + 1}: what's seen`} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); addAfter(n); } }} />
              </div>
              {i >= 0 && shownLines.length > 1
                ? <button type="button" className="tcs-x" onClick={() => { if (!(l.say || l.see || "").trim() || confirmTap(`Remove sentence ${n + 1}?`)) removeLine(i, k); }} aria-label={`Remove sentence ${n + 1}`}>×</button>
                : <span className="tcs-x" aria-hidden="true" />}
            </li>
          ))}
        </ol>
        <button type="button" className="achip tcs-add" onClick={() => addAfter(shownLines.length - 1)}>+ Sentence</button>
        {hooks && <HookPicker kind="cta" current={body.cta} onPick={(v) => set("cta", v)} />}
        {hasCloser && <label className="tcs-edge"><span>Closer</span><Grow value={body.cta} onChange={(v) => set("cta", v)} rows={1} ariaLabel="Closer" /></label>}
      </div>
    );
  }

  return (
    <div className="tc">
      {/* Only what a script needs is showing (2026-11-17, Brandon: "a lot on
          these cards… confusing what is literally only necessary"): the hook,
          the scenes, the closing line. Everything else is in one fold below. */}
      <div className="tc-plan tc-plan-min">
        <PlanField label="The hook: the first words or first thing on screen" value={body.hook} onChange={(v) => set("hook", v)} placeholder={HOOK_PH[style] || "The first words or first thing on screen"} wide />
        <HookPicker current={body.hook} onPick={(v) => set("hook", v)} />
      </div>

      <div className="sday-sechead">
        <h3>Scenes — said | seen</h3>
        {secsTotal > 0 && <span className="gcard-meta">{secsTotal}s on screen</span>}
        {onPrompt && all.some((l) => l.say.trim()) && <button type="button" className="achip" onClick={onPrompt}>▶ Teleprompter</button>}
        {all.length >= 4 && <span className="tc-filters" role="group" aria-label="Show lines where the viewer sees">
          <button type="button" className={"achip" + (filter === "" ? " is-on" : "")} onClick={() => setFilter("")}>All · {all.length}</button>
          {SEE_TAGS.map((t) => (
            <button key={t.id} type="button" className={"achip tc-tag-" + t.id + (filter === t.id ? " is-on" : "")} onClick={() => setFilter(filter === t.id ? "" : t.id)}>{t.label} · {counts[t.id]}</button>
          ))}
        </span>}
      </div>
      {scenes.length === 0 && (<>
        <p className="gcard-meta">Label a scene, then one line per beat: the <strong>words</strong> on the left, what the <strong>viewer sees</strong> on the right — tagged talent, place, thing or text on screen.</p>
        <button type="button" className="abtn tc-addscene tc-addscene-first" onClick={() => addScene(-1)}>+ Add the first scene</button>
      </>)}
      {/* The hook is already line one in the teleprompter and Film mode. Say so
          here, so nobody types it again as scene 1 line 1 (Brandon 2026-11-18:
          "doing it two times? redundant no?"). */}
      {scenes.length > 0 && !filter && (
        <p className="tc-opens">
          <span className="tc-opens-tag">Goes first</span>
          {(body.hook || "").trim()
            ? (hookTwice
              ? <span><strong>{body.hook.trim()}</strong> <em>Your hook. Line 1 below says the same words. That is okay: it is only read once. Keep line 1 for what the camera sees.</em></span>
              : <span><strong>{body.hook.trim()}</strong> <em>Your hook, from the box above. Do not type it again. Scene 1 starts after it.</em></span>)
            : <span><em>Your hook goes first. Type it in the box above, not here. Scene 1 starts after it.</em></span>}
        </p>
      )}
      {scenes.map((sc, i) => {
        const shown = sc.lines.map((l, k) => ({ l, k })).filter(({ l }) => !filter || l.tag === filter);
        if (filter && shown.length === 0) return null;
        return (
          <section key={i} className="tc-scene">
            <div className="scr-stephead">
              <input className="tc-label" value={sc.label} onChange={(e) => setScene(i, { label: e.target.value })} placeholder={`Scene ${i + 1}`} aria-label={`Scene ${i + 1} label`} maxLength={120} />
              <span className="scr-stepactions">
                <button type="button" className="achip" onClick={() => moveScene(i, -1)} disabled={i === 0} aria-label="Move scene up">↑</button>
                <button type="button" className="achip" onClick={() => moveScene(i, 1)} disabled={i === scenes.length - 1} aria-label="Move scene down">↓</button>
                <button type="button" className="achip" onClick={() => addScene(i)}>+ Scene after</button>
                <button type="button" className="achip achip-danger" onClick={() => { if (!sc.lines.some((l) => l.say || l.see) || confirmTap(`Remove ${sc.label || `Scene ${i + 1}`} and its ${sc.lines.length} line${sc.lines.length === 1 ? "" : "s"}?`)) delScene(i); }} aria-label="Remove scene">✕</button>
              </span>
            </div>
            <div className="tc-table" role="table">
              <div className="tc-head" role="row" aria-hidden="true"><span /><span>🗣 What&apos;s said</span><span>👁 What&apos;s seen</span><span /></div>
              {shown.map(({ l, k }) => (
                <div key={k} data-line={`${i}:${k}`} className={"tc-row" + (l.done ? " is-done" : "")} role="row">
                  <label className="tc-done" title="Filmed"><input type="checkbox" checked={Boolean(l.done)} onChange={(e) => setLine(i, k, { done: e.target.checked })} /><span>{k + 1}</span></label>
                  <Grow className="tc-say" value={l.say} onChange={(v) => setLine(i, k, { say: v })} rows={2} placeholder={i === 0 && k === 0 ? "What's said right after the hook — or (no talking)" : "The exact words — or (no talking)"} ariaLabel={`Line ${k + 1}: what's said`} />
                  <div className="tc-see">
                    <span className="tc-seehead">
                      <select value={l.tag} onChange={(e) => setLine(i, k, { tag: e.target.value })} aria-label={`Line ${k + 1}: what's on camera`}>
                        {SEE_TAGS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                      </select>
                      <label className="tc-secs">secs<input type="number" min={0} max={3600} value={l.secs || ""} onChange={(e) => setLine(i, k, { secs: Number(e.target.value) })} aria-label={`Line ${k + 1}: seconds`} /></label>
                    </span>
                    <Grow value={l.see} onChange={(v) => setLine(i, k, { see: v })} rows={2} placeholder={l.tag === "talent" ? "Who, doing what, framed how (wide / medium / close)" : l.tag === "place" ? "The spot, the angle, the light" : l.tag === "text" ? "The words on screen" : l.tag === "broll" ? "The extra shot: hands, textures, the sign, the street" : "The product / prop, how close — amounts for a recipe"} ariaLabel={`Line ${k + 1}: what's seen`} />
                  </div>
                  <span className="tc-rowactions">
                    <button type="button" className="achip" onClick={() => moveLine(i, k, -1)} disabled={k === 0} aria-label="Move line up">↑</button>
                    <button type="button" className="achip" onClick={() => moveLine(i, k, 1)} disabled={k === sc.lines.length - 1} aria-label="Move line down">↓</button>
                    <button type="button" className="achip" onClick={() => addLine(i, k)} aria-label="Add a line after">+</button>
                    <button type="button" className="achip achip-danger" onClick={() => delLine(i, k)} aria-label="Remove line">✕</button>
                  </span>
                </div>
              ))}
            </div>
            {!filter && <button type="button" className="achip" onClick={() => addLine(i, sc.lines.length - 1)}>+ Add a line</button>}
          </section>
        );
      })}
      {scenes.length > 0 && !filter && <button type="button" className="abtn tc-addscene" onClick={() => addScene(scenes.length - 1)}>+ Add a scene</button>}
      {filter && <p className="gcard-meta">Showing only lines where the viewer sees <strong>{SEE_LABEL[filter].toLowerCase()}</strong>. <button type="button" className="rm-linkbtn" onClick={() => setFilter("")}>Show all</button></p>}

      <div className="scr-grid tc-close">
        <PlanField label="Call to action: the closing line" value={body.cta} onChange={(v) => set("cta", v)} placeholder="One ask: stop in, order, book, follow" wide />
        <HookPicker kind="cta" current={body.cta} onPick={(v) => set("cta", v)} />
        {ctaTwice && <p className="gcard-meta tc-oncenote">Your last scene line already says this. That is okay: it is only read once.</p>}
      </div>

      <details className="tc-fold tc-rest" open={restOpen}>
        <summary>More for this card{restFilled.length ? <em> · filled in: {restFilled.join(", ")}</em> : <em> · kind of piece, who and where, length, B-roll, caption, interview questions</em>}</summary>
        <div className="tc-style" role="group" aria-label="What kind of piece">
          <span className="kick-sm">What kind of piece?</span>
          {STYLES.map((t) => (
            <button key={t.id} type="button" className={"achip" + (style === t.id ? " is-on" : "")} aria-pressed={style === t.id} onClick={() => set("style", style === t.id ? "" : t.id)}>{t.label}</button>
          ))}
        </div>
        <div className="scr-grid">
          <PlanField label="What it's for" value={body.goal} onChange={(v) => set("goal", v)} placeholder="Trust, proof, craving, teaching, or selling one thing" />
          <PlanField label="Who's on camera" value={body.on_camera} onChange={(v) => set("on_camera", v)} placeholder="Who's in it" />
          <PlanField label="Where" value={body.where} onChange={(v) => set("where", v)} placeholder="The spot, the light" />
          <PlanField label="Finished length" value={body.length} onChange={(v) => set("length", v)} placeholder={style === "photos" ? "How many photos" : "30–45s"} />
          <PlanField label={NEEDS_LABEL[style] || "What to have ready"} value={(body.needs || []).join("\n")} onChange={(v) => set("needs", v.split("\n"))} placeholder={NEEDS_PH[style] || "One per line"} wide />
          <PlanField label="Notes" value={body.notes} onChange={(v) => set("notes", v)} placeholder="Timing, safety, shoot this first" />
          {extra}
          <PlanField label="B-roll to grab" value={(body.broll || []).join("\n")} onChange={(v) => set("broll", v.split("\n"))} placeholder="One per line" />
          <PlanField label="Caption" value={body.caption} onChange={(v) => set("caption", v)} placeholder="1–3 lines + hashtags" />
        </div>
        {askOpen ? (
          <QuestionsEditor body={body} setBody={setBody} />
        ) : (
          <button type="button" className="achip tc-askbtn" onClick={() => setAskOpen(true)}>+ Interview questions</button>
        )}
      </details>
    </div>
  );
}

// ---------- Questions ----------
export function QuestionsEditor({ body, setBody }) {
  const qs = body.questions || [];
  const [bulk, setBulk] = useState(false);
  const [paste, setPaste] = useState("");
  const setQs = (fn) => setBody((b) => ({ ...b, questions: fn(b.questions || []) }));
  const setQ = (i, patch) => setQs((q) => q.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const addQ = (i) => setQs((q) => { const out = [...q]; out.splice(i + 1, 0, blankQuestion()); return out; });
  const delQ = (i) => setQs((q) => q.filter((_, j) => j !== i));
  const moveQ = (i, d) => setQs((q) => { const j = i + d; if (j < 0 || j >= q.length) return q; const out = [...q]; [out[i], out[j]] = [out[j], out[i]]; return out; });
  function addMany(e) {
    e.preventDefault();
    const fresh = paste.split("\n").map((x) => x.replace(/^\s*(\d+[.)]|[-•*])\s*/, "").trim()).filter(Boolean).map((q) => ({ ...blankQuestion(), q }));
    if (fresh.length) setQs((q) => [...q, ...fresh]);
    setPaste(""); setBulk(false);
  }
  return (
    <div className="qc">
      <div className="sday-sechead">
        <h3>Questions — in the order you&apos;ll ask them</h3>
        <span className="gcard-meta">{qs.length} question{qs.length === 1 ? "" : "s"}</span>
      </div>
      {qs.length === 0 && !bulk && (
        <p className="gcard-meta">Your prompts for whoever is on camera; room under each for the answer you&apos;re after or what they said. <button type="button" className="rm-linkbtn" onClick={() => addQ(-1)}>Add the first question</button> · <button type="button" className="rm-linkbtn" onClick={() => setBulk(true)}>Paste a list</button></p>
      )}
      <ol className="qc-list">
        {qs.map((x, i) => (
          <li key={i} className={"qc-item" + (x.done ? " is-done" : "")}>
            <div className="qc-row">
              <label className="tc-done" title="Asked"><input type="checkbox" checked={Boolean(x.done)} onChange={(e) => setQ(i, { done: e.target.checked })} /><span>{i + 1}</span></label>
              <Grow className="qc-q" value={x.q} onChange={(v) => setQ(i, { q: v })} rows={1} placeholder="The question, as you'd ask it" ariaLabel={`Question ${i + 1}`} />
              <span className="tc-rowactions">
                <button type="button" className="achip" onClick={() => moveQ(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                <button type="button" className="achip" onClick={() => moveQ(i, 1)} disabled={i === qs.length - 1} aria-label="Move down">↓</button>
                <button type="button" className="achip" onClick={() => addQ(i)} aria-label="Add a question after">+</button>
                <button type="button" className="achip achip-danger" onClick={() => delQ(i)} aria-label="Remove question">✕</button>
              </span>
            </div>
            <Grow className="qc-a" value={x.a} onChange={(v) => setQ(i, { a: v })} rows={1} placeholder="The answer you're after, or what they said" ariaLabel={`Answer ${i + 1}`} />
          </li>
        ))}
      </ol>
      {bulk ? (
        <form className="qc-bulk" onSubmit={addMany}>
          <textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"One question per line:\nWhat made you start baking gluten-free?\nWhat's the one thing people drive out here for?"} autoFocus />
          <div className="gcard-actions">
            <button type="submit" className="abtn" disabled={!paste.trim()}>Add them</button>
            <button type="button" className="achip" onClick={() => { setBulk(false); setPaste(""); }}>Cancel</button>
          </div>
        </form>
      ) : qs.length > 0 && (
        <div className="gcard-actions">
          <button type="button" className="achip" onClick={() => addQ(qs.length - 1)}>+ Add a question</button>
          <button type="button" className="achip" onClick={() => setBulk(true)}>Paste a list</button>
        </div>
      )}
    </div>
  );
}
