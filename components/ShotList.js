"use client";
// Everything left to film once the talking is done, in the order it is filmed
// (lib/shots.js). Pulled from the cards, so nothing is typed twice. Tap a shot
// when you have it; "Change the order" moves shots and whole spots.
// 2026-12-30: this replaces the list grouped by talent / place / B-roll.
import { useEffect, useRef, useState } from "react";
import { bySpot, moveShot, moveSpot, renameSpot, sendToSpot } from "../lib/shots";
import { stripEmph } from "../lib/emphasis";

export default function ShotList({ shots, words = [], talking = 0, unsaved = 0, hideGot = false, onTick, onOrder = null, onOpenCard = null }) {
  const [edit, setEdit] = useState(false);
  const [hideDone, setHideDone] = useState(hideGot);
  const [fresh, setFresh] = useState([]); // just ticked: stays a moment, in case it was the wrong one
  const [naming, setNaming] = useState(""); // the shot going to a new stop
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const tick = (x, done) => {
    onTick(x, done);
    if (!done) return;
    setFresh((f) => [...f, x.key]);
    timers.current.push(setTimeout(() => setFresh((f) => f.filter((k) => k !== x.key)), 4000));
  };
  if (!shots.length) return null;
  const total = shots.length, done = shots.filter((x) => x.done).length;
  const num = new Map(shots.map((x, i) => [x.key, i + 1]));
  const groups = bySpot(shots);
  return (
    <section className="shotlist" aria-label="Shot list, in filming order">
      <div className="shotlist-head">
        <div>
          <h2>Shot list</h2>
          <p className="gcard-meta">{talking ? "Film these after all the talking, top to bottom." : "Film these top to bottom."}</p>
        </div>
        <p className="shotlist-count"><strong>{done}</strong> of {total} shot</p>
      </div>
      <div className="shotlist-bar" role="progressbar" aria-label="Shots filmed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}><span style={{ width: `${Math.round((done / total) * 100)}%` }} /></div>
      <div className="shotlist-tools">
        {onOrder && <button type="button" className={"achip" + (edit ? " is-on" : "")} aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? "Done moving" : "Change the order"}</button>}
        {!edit && done > 0 && <button type="button" className="achip" onClick={() => setHideDone(!hideDone)}>{hideDone ? `Show the ${done} I have` : "Hide the ones I have"}</button>}
      </div>
      {unsaved > 0 && <p className="shotlist-unsaved" role="status">{unsaved} not saved yet. Trying again.</p>}
      {done === total && <p className="shotlist-allgot">You have every shot.</p>}
      {groups.map((g, gi) => {
        const items = hideDone && !edit ? g.items.filter((x) => !x.done || fresh.includes(x.key)) : g.items;
        if (!items.length) return null;
        const name = g.spot || "Anywhere";
        return (
          <div key={g.items[0].key} className="shotlist-spot">
            {edit ? (
              <div className="shotlist-spotedit">
                <input key={g.spot} type="text" defaultValue={g.spot} maxLength={80} placeholder="Where you are" aria-label={`Name of spot ${gi + 1}`} onBlur={(e) => { const v = e.target.value.trim(); if (v !== g.spot) onOrder(renameSpot(shots, gi, v)); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
                <button type="button" className="achip" disabled={gi === 0} onClick={() => onOrder(moveSpot(shots, gi, -1))} aria-label={`Move all of ${name} earlier`}>↑ All</button>
                <button type="button" className="achip" disabled={gi === groups.length - 1} onClick={() => onOrder(moveSpot(shots, gi, 1))} aria-label={`Move all of ${name} later`}>↓ All</button>
              </div>
            ) : <h3>{name}</h3>}
            <ol className="shotlist-items">
              {items.map((x) => (
                <li key={x.key} className={"shotlist-item" + (x.done ? " is-done" : "")}>
                  <label>
                    <input type="checkbox" checked={x.done} onChange={(e) => tick(x, e.target.checked)} />
                    <span className="shotlist-text">
                      <span className="shotlist-see"><b>{num.get(x.key)}.</b> {x.see}</span>
                      {x.say && <span className="shotlist-say">{x.photo ? "Said" : "Goes under"}: “{stripEmph(x.say)}”</span>}
                    </span>
                  </label>
                  {edit ? (
                    <span className="shotlist-moves">
                      <button type="button" className="achip" disabled={num.get(x.key) === 1} onClick={() => onOrder(moveShot(shots, x.key, -1))} aria-label={`Move shot ${num.get(x.key)} earlier`}>↑</button>
                      <button type="button" className="achip" disabled={num.get(x.key) === total} onClick={() => onOrder(moveShot(shots, x.key, 1))} aria-label={`Move shot ${num.get(x.key)} later`}>↓</button>
                      {naming === x.key ? (
                        <input type="text" autoFocus maxLength={80} placeholder="Name the new stop" aria-label={`New stop for shot ${num.get(x.key)}`} onBlur={(e) => { const v = e.target.value.trim(); setNaming(""); if (v) onOrder(sendToSpot(shots, x.key, null, v)); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.stopPropagation(); setNaming(""); } }} />
                      ) : (
                        <select value="" aria-label={`Move shot ${num.get(x.key)} to another stop`} onChange={(e) => (e.target.value === "new" ? setNaming(x.key) : onOrder(sendToSpot(shots, x.key, Number(e.target.value))))}>
                          <option value="" disabled>Move to…</option>
                          {groups.map((o, oi) => oi !== gi && <option key={oi} value={oi}>{o.spot || "Anywhere"}</option>)}
                          <option value="new">New stop…</option>
                        </select>
                      )}
                    </span>
                  ) : onOpenCard ? <button type="button" className="shotlist-card" onClick={() => onOpenCard(x)}>{x.photo ? "Photo" : "Video"} for “{x.card}”</button>
                    : <span className="shotlist-card is-plain">{x.photo ? "Photo" : "Video"} for “{x.card}”</span>}
                </li>
              ))}
            </ol>
          </div>
        );
      })}
      {words.length > 0 && !edit && (
        <details className="shotlist-words">
          <summary>Words on screen ({words.length}): added when you edit, nothing to film</summary>
          <ul>{words.map((w, i) => <li key={i}>“{stripEmph(w.text)}” <span>{w.card}</span></li>)}</ul>
        </details>
      )}
    </section>
  );
}
