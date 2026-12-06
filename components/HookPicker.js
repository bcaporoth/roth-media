"use client";

// "Need a hook?" under the hook box on a script (2026-12-05). Pick an angle,
// fill three blanks once, tap a line and it lands in the hook. lib/hooks.js
// holds the lines. Nothing is saved here: the script saves the hook itself.

import { useState } from "react";
import { HOOK_ANGLES, HOOK_BLANKS, CTA_ANGLES, CTA_BLANKS, fillHook } from "../lib/hooks";

// kind="cta" is the same picker for the closing line.
export default function HookPicker({ current = "", onPick, kind = "hook" }) {
  const cta = kind === "cta";
  const ANGLES = cta ? CTA_ANGLES : HOOK_ANGLES;
  const BLANKS = cta ? CTA_BLANKS : HOOK_BLANKS;
  const word = cta ? "closing line" : "hook";
  const [open, setOpen] = useState(false);
  const [angle, setAngle] = useState("possible");
  const [vals, setVals] = useState({});
  const [picked, setPicked] = useState("");
  if (!open) return <div className="hk wide"><button type="button" className="achip" onClick={() => setOpen(true)}>💡 Need a {word}?</button></div>;
  const a = ANGLES.find((x) => x.id === angle);
  const use = (line) => {
    if ((current || "").trim() && current.trim() !== picked && !window.confirm(`Replace the ${word} that is there now?`)) return;
    setPicked(line); onPick(line);
  };
  return (
    <div className="hk wide is-open">
      <div className="hk-top">
        <strong>Pick a {word}</strong>
        <button type="button" className="rm-linkbtn" onClick={() => setOpen(false)}>Close</button>
      </div>
      <div className={"hk-blanks" + (cta ? " is-four" : "")}>
        {BLANKS.map((b) => (
          <label key={b.id} className="scr-field"><span>{b.label}</span><input value={vals[b.id] || ""} placeholder={b.ph} onChange={(e) => setVals((v) => ({ ...v, [b.id]: e.target.value }))} /></label>
        ))}
      </div>
      <div className="hk-angles" role="group" aria-label={`Kind of ${word}`}>
        {ANGLES.map((x) => <button type="button" key={x.id} className={"achip" + (x.id === angle ? " hk-on" : "")} aria-pressed={x.id === angle} onClick={() => setAngle(x.id)}>{x.name}</button>)}
      </div>
      <p className="hk-say">{a.say}</p>
      <ul className="hk-list">
        {a.hooks.map((h) => { const line = fillHook(h, vals); return (
          <li key={h}><button type="button" className={"hk-line" + (picked === line ? " is-picked" : "")} onClick={() => use(line)}><span>{line}</span><em>{picked === line ? "In your script ✓" : "Use"}</em></button></li>
        ); })}
      </ul>
    </div>
  );
}
