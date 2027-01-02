// How a shoot day runs (2026-12-30, Brandon: "when we film, we must film in a
// way that is all in order. After I see the scripts, I must see a
// chronological shot list of things that I need to shoot after all of the
// talking roll is done"): every script with talking first, then ONE list of
// everything else, in filming order.
//
// The shots stay on their cards. The order lives on the day, as
// shoot_days.brief.shots: [{ k, spot }], first to last. `k` is shotKey();
// `spot` is where he is standing (the heading). A shot that isn't in it yet
// (new, or reworded) goes right after the shot before it on its card.

import { cleanBody as cleanWhole, runningOrder } from "./scripts";
import { clientLines, silent, talks } from "./client-script";
import { stripEmph } from "./emphasis";

// Old versions of a card play no part here, and cleaning them all is slow.
const cleanBody = (b) => cleanWhole({ ...(b || {}), history: undefined });

const norm = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 160);
export const shotKey = (scriptId, see, nth = 1) => `${scriptId}|${norm(see)}${nth > 1 ? `#${nth}` : ""}`;

export const isPhotos = (s) => s.kind === "photos" || s.body?.style === "photos";
export const hasTalk = (s) => !isPhotos(s) && talks(clientLines(s.kind, cleanBody(s.body)));

// Cards in the order the day is filmed: talking, then the rest.
export function filmOrder(day, scripts = []) {
  const talk = scripts.filter(hasTalk);
  return { talk: talk.length, order: runningOrder(day, [...talk, ...scripts.filter((s) => !hasTalk(s))]) };
}

// Is this line part of the talking (words on camera), and does it need its own
// shot afterwards? A B-roll line with words over it is both: the words are
// recorded with the talking (done), the picture is shot later (got).
export const lineTalks = (l) => !silent(l.say);
const shotOf = (l, photo) => {
  const see = (l.see || "").trim();
  if (l.tag === "text") return "";
  if (photo) return see || (lineTalks(l) ? stripEmph(l.say).trim() : ""); // a photo is a photo, words or not
  if (!lineTalks(l)) return see;
  return l.tag === "broll" ? see || "Something to show while they talk" : "";
};

// Every shot left once the talking is done, card by card.
function cardShots(s) {
  const b = cleanBody(s.body), photo = isPhotos(s), seen = {}, out = [];
  const add = (see, done, at, say = "") => {
    const n = norm(see); seen[n] = (seen[n] || 0) + 1;
    out.push({ key: shotKey(s.id, see, seen[n]), scriptId: s.id, card: s.title || "Untitled", spot: b.where.trim() || (photo ? "Photos" : ""), photo, see: see.trim(), say, done: Boolean(done), at });
  };
  b.scenes.forEach((sc, scene) => sc.lines.forEach((l, line) => {
    const see = shotOf(l, photo);
    if (!see) return;
    if (photo || !lineTalks(l)) add(see, l.done, { scene, line }, photo && l.see.trim() && lineTalks(l) ? l.say : "");
    else add(see, l.got, { scene, line, shot: true }, l.say);
  }));
  b.steps.forEach((st, step) => { const see = [st.do, st.shot].filter((x) => x.trim()).join(" · "); if ((photo || silent(st.say)) && see) add(see, st.done, { step }); });
  const got = new Set(b.broll_done);
  b.broll.forEach((x, broll) => add(x, got.has(x), { broll }));
  return out;
}

export const cleanShotOrder = (list) => (Array.isArray(list) ? list : []).slice(0, 600)
  .map((x) => ({ k: String(x?.k || "").slice(0, 220), ...(typeof x?.spot === "string" ? { spot: x.spot.trim().slice(0, 80) } : {}) })).filter((x) => x.k);

export function dayShots(scripts = [], saved = []) {
  const cards = filmOrder(null, scripts).order.map(cardShots);
  const natural = cards.flat();
  const order = cleanShotOrder(saved);
  if (!order.length) {
    // Nothing arranged yet: one spot at a time, so he isn't walking back and forth.
    const spots = [...new Set(natural.map((x) => x.spot.toLowerCase()))];
    return spots.flatMap((p) => natural.filter((x) => x.spot.toLowerCase() === p));
  }
  const by = new Map(natural.map((x) => [x.key, x]));
  const out = [];
  for (const { k, spot } of order) if (by.has(k)) { out.push({ ...by.get(k), ...(spot === undefined ? {} : { spot }) }); by.delete(k); }
  for (const card of cards) card.forEach((x, i) => {
    if (!by.has(x.key)) return;
    const before = i ? out.findIndex((y) => y.key === card[i - 1].key) : -1;
    const after = i || before >= 0 ? -1 : out.findIndex((y) => y.scriptId === x.scriptId);
    const at = before >= 0 ? before + 1 : after >= 0 ? after : out.length;
    const near = before >= 0 ? out[before] : after >= 0 ? out[after] : null;
    out.splice(at, 0, near ? { ...x, spot: near.spot } : x);
    by.delete(x.key);
  });
  return out;
}

// Shots at the same spot, one after another → [{ spot, items }].
export function bySpot(shots) {
  const out = [];
  for (const x of shots) {
    const last = out[out.length - 1];
    if (last && last.spot.toLowerCase() === x.spot.toLowerCase()) last.items.push(x); else out.push({ spot: x.spot, items: [x] });
  }
  return out;
}

// One step up (-1) or down (1). At the edge of a spot it joins the next spot.
export function moveShot(shots, key, dir) {
  const i = shots.findIndex((x) => x.key === key), j = i + dir;
  if (i < 0 || j < 0 || j >= shots.length) return shots;
  const next = [...shots];
  if (next[i].spot.toLowerCase() !== next[j].spot.toLowerCase()) next[i] = { ...next[i], spot: next[j].spot };
  else [next[i], next[j]] = [next[j], next[i]];
  return next;
}
// Straight to a stop: the end of group `to`, or a new stop at the end of the list.
export function sendToSpot(shots, key, to, name = "") {
  const x = shots.find((y) => y.key === key);
  const target = to === null ? null : bySpot(shots)[to];
  if (!x || (target && target.items.includes(x))) return shots;
  const rest = shots.filter((y) => y !== x);
  if (!target) return [...rest, { ...x, spot: name }];
  rest.splice(rest.indexOf(target.items[target.items.length - 1]) + 1, 0, { ...x, spot: target.spot });
  return rest;
}
export function moveSpot(shots, index, dir) {
  const g = bySpot(shots), j = index + dir;
  if (j < 0 || j >= g.length) return shots;
  [g[index], g[j]] = [g[j], g[index]];
  return g.flatMap((x) => x.items);
}
export const renameSpot = (shots, index, spot) => bySpot(shots).flatMap((g, i) => (i === index ? g.items.map((x) => ({ ...x, spot })) : g.items));
export const toShotOrder = (shots) => shots.map((x) => ({ k: x.key, spot: x.spot }));

// Words that go on the screen: added while editing, nothing to film.
export const screenWords = (scripts = []) => scripts.flatMap((s) => cleanBody(s.body).scenes.flatMap((sc) => sc.lines).filter((l) => l.tag === "text" && silent(l.say) && l.see.trim()).map((l) => ({ card: s.title || "Untitled", text: l.see.trim() })));

// What else a card with no talking says, so nothing written on it goes missing
// from Film mode or the printed sheet. → [{ id, title, bits: [[label, text]] }]
export const cardNotes = (scripts = []) => scripts.filter((s) => !hasTalk(s)).map((s) => {
  const b = cleanBody(s.body);
  return { id: s.id, title: s.title || "Untitled", bits: [["For", b.goal], ["Must have", b.hook], ["On camera", b.on_camera], ["Have ready", b.needs.join(", ")], ["Close with", b.cta], ["Caption", b.caption], ["Notes", b.notes]].filter(([, t]) => t && t.trim()) };
}).filter((x) => x.bits.length);

// Tick one line of a card: { scene, line }, { scene, line, shot }, { step }, { question } or { broll }.
export function applyTick(raw, at, done) {
  const b = cleanWhole(raw);
  if (at.broll !== undefined) { const got = new Set(b.broll_done), x = b.broll[at.broll]; if (done) got.add(x); else got.delete(x); b.broll_done = [...got].filter(Boolean); }
  else if (at.question !== undefined) { if (b.questions[at.question]) b.questions[at.question].done = done; }
  else if (at.step !== undefined) { if (b.steps[at.step]) b.steps[at.step].done = done; }
  else { const l = b.scenes[at.scene]?.lines[at.line]; if (l) l[at.shot ? "got" : "done"] = done; }
  return b;
}
export function tickText(raw, at) {
  const b = cleanBody(raw);
  const x = at.broll !== undefined ? b.broll[at.broll] : at.question !== undefined ? b.questions[at.question]?.q : at.step !== undefined ? b.steps[at.step] : b.scenes[at.scene]?.lines[at.line];
  return typeof x === "object" && x ? [x.say, x.see, x.do, x.shot].filter(Boolean).join("|") : x || "";
}

// A shot's place in the order is remembered by its words (shotKey). When a card
// is saved with a shot reworded, its place moves to the new words, so fixing a
// typo never sends it to the end of the list (2027-01-02). → the new order.
export function rekeyShots(saved, before, after) {
  const order = cleanShotOrder(saved);
  const was = cardShots(before).map((x) => x.key), now = cardShots(after).map((x) => x.key);
  const wasSet = new Set(was), nowSet = new Set(now);
  const to = new Map();
  // Between two shots that did not change, the ones that did line up.
  const gaps = (keys, other) => { const out = [[]]; for (const k of keys) if (other.has(k)) out.push([]); else out[out.length - 1].push(k); return out; };
  const kept = (keys, other) => keys.filter((k) => other.has(k)).join("\n");
  const pair = (gone, fresh) => {
    const left = [...fresh];
    const words = (k) => new Set(k.slice(k.indexOf("|") + 1).split(" "));
    const rest = gone.filter((g) => {
      const a = words(g);
      const i = left.findIndex((f) => { const b = words(f); return [...a].filter((w) => b.has(w)).length / Math.max(1, Math.min(a.size, b.size)) >= 0.5; });
      if (i < 0) return true;
      to.set(g, left.splice(i, 1)[0]);
      return false;
    });
    if (rest.length === left.length) rest.forEach((g, i) => to.set(g, left[i]));
  };
  if (kept(was, nowSet) === kept(now, wasSet)) { const a = gaps(was, nowSet), b = gaps(now, wasSet); a.forEach((g, i) => pair(g, b[i])); }
  else pair(was.filter((k) => !nowSet.has(k)), now.filter((k) => !wasSet.has(k)));
  return order.map((x) => (to.has(x.k) ? { ...x, k: to.get(x.k) } : x));
}
