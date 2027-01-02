// The project page you type on (components/DayDoc.js, 2027-01-02): the parts
// that are plain data, so they can be checked without a browser.

import { blankLine, cleanBody, withoutHistory } from "./scripts";

// Every line gets a name of its own (_k) while the page is open, so moving or
// splitting lines never mixes up the boxes. The server drops it on save.
let n = 0;
export const newLine = (patch = {}) => ({ ...blankLine(), ...patch, _k: `l${++n}` });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plainBody = (body) => withoutHistory(body);

// A script as the page holds it. `prev` keeps the line names when the same
// script comes back from the server, so nothing jumps under the cursor. The
// first time they come from the script's id: the server and browser must agree.
export function docOf(script, prev = null) {
  const body = plainBody(script.body);
  const old = (prev?.body.scenes || []).flatMap((sc) => sc.lines);
  const count = body.scenes.reduce((t, sc) => t + sc.lines.length, 0);
  let at = 0;
  body.scenes = body.scenes.map((sc) => ({ ...sc, lines: sc.lines.map((l) => { const was = old[at++]; return { ...l, _k: old.length === count && was ? was._k : !prev && script.id ? `${script.id}.${at}` : newLine()._k }; }) }));
  return { title: script.title || "", kind: script.kind, status: script.status, minutes: script.minutes || 0, body: withRoom(body) };
}
// There is always a line to type on.
export function withRoom(body) {
  const scenes = (body.scenes || []).filter((sc) => sc.lines.length);
  return { ...body, scenes: scenes.length ? scenes : [{ label: "", lines: [newLine()] }] };
}

// What goes to the server, and what "has it changed" is judged by.
export const patchOf = (doc) => ({ title: doc.title, kind: doc.kind, status: doc.status, minutes: doc.minutes, body: cleanBody(doc.body) });
export const sameDoc = (a, b) => same(patchOf(a), patchOf(b));

// ---- lines ----
export const flatLines = (doc) => doc.body.scenes.flatMap((sc) => sc.lines);
const setScenes = (doc, scenes) => ({ ...doc, body: withRoom({ ...doc.body, scenes }) });
export const setLine = (doc, k, patch) => setScenes(doc, doc.body.scenes.map((sc) => (sc.lines.some((l) => l._k === k) ? { ...sc, lines: sc.lines.map((l) => (l._k === k ? { ...l, ...patch } : l)) } : sc)));
export const insertAfter = (doc, k, lines) => setScenes(doc, doc.body.scenes.map((sc) => { const i = sc.lines.findIndex((l) => l._k === k); return i < 0 ? sc : { ...sc, lines: [...sc.lines.slice(0, i + 1), ...lines, ...sc.lines.slice(i + 1)] }; }));
export const removeLine = (doc, k) => setScenes(doc, doc.body.scenes.map((sc) => ({ ...sc, lines: sc.lines.filter((l) => l._k !== k) })));
// To place `to` in the one running list. Scenes keep their sizes and names.
export function moveLine(doc, k, to) {
  const all = flatLines(doc), from = all.findIndex((l) => l._k === k);
  if (from < 0 || to < 0 || to >= all.length || to === from) return doc;
  const [it] = all.splice(from, 1);
  all.splice(to, 0, it);
  let at = 0;
  return setScenes(doc, doc.body.scenes.map((sc) => ({ ...sc, lines: all.slice(at, (at += sc.lines.length)) })));
}

// ---- pasting ----
// A table copied from a Google Doc or Sheet: rows of [said, seen]. Lines of
// plain text: one line each, in the column the cursor is in.
const HEAD = /^(#|what['’]?s (said|seen)|said|seen|say|see)$/i;
export function rowsFromCells(table) {
  return table.map((cells) => cells.map((c) => String(c || "").replace(/\s+/g, " ").trim()))
    .filter((c) => c.length > 1 && c.some(Boolean) && !c.every((x) => !x || HEAD.test(x)))
    .map((c) => (c.length > 2 && /^\d+\.?$/.test(c[0]) ? c.slice(1) : c))
    .map(([say, see]) => {
      const text = /^words on (the )?screen:\s*/i.exec(see || "");
      return text ? { say, see: see.slice(text[0].length), tag: "text" } : { say: say || "", see: see || "", tag: say ? "talent" : "broll" };
    });
}
export const rowsFromText = (text, field) => String(text || "").split(/\r?\n/).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean).map((t) => ({ [field]: t }));

// ---- two people at once ----
// base = what both started from. Changes in different places are both kept.
// → { doc, clash }: clash = the same box was changed by both (ours stays in).
export function merge3(base, mine, theirs) {
  let clash = false;
  const pick = (b, m, t) => { if (same(m, t) || same(t, b)) return m; if (same(m, b)) return t; clash = true; return m; };
  const B = patchOf(base), M = patchOf(mine), T = patchOf(theirs);
  const out = { ...Object.fromEntries(["title", "kind", "status", "minutes"].map((f) => [f, pick(B[f], M[f], T[f])])), body: {} };
  for (const f of Object.keys(M.body)) out.body[f] = f === "scenes" ? null : pick(B.body[f], M.body[f], T.body[f]);
  const shape = (b) => JSON.stringify(b.scenes.map((sc) => sc.lines.length));
  if (shape(B.body) === shape(M.body) && shape(B.body) === shape(T.body)) {
    out.body.scenes = M.body.scenes.map((sc, i) => ({ label: pick(B.body.scenes[i].label, sc.label, T.body.scenes[i].label), lines: sc.lines.map((l, k) => { const b = B.body.scenes[i].lines[k], t = T.body.scenes[i].lines[k]; return Object.fromEntries([...new Set([...Object.keys(l), ...Object.keys(t)])].map((f) => [f, pick(b[f], l[f], t[f])])); }) }));
  } else out.body.scenes = pick(B.body.scenes, M.body.scenes, T.body.scenes);
  return { doc: docOf(out, mine), clash };
}
