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

import { cleanBody, runningOrder } from "./scripts";
import { clientLines, silent, talks } from "./client-script";

const norm = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 160);
export const shotKey = (scriptId, see, nth = 1) => `${scriptId}|${norm(see)}${nth > 1 ? `#${nth}` : ""}`;

export const isPhotos = (s) => s.kind === "photos" || s.body?.style === "photos";
export const hasTalk = (s) => !isPhotos(s) && talks(clientLines(s.kind, s.body));

// Cards in the order the day is filmed: talking, then the rest.
export function filmOrder(day, scripts = []) {
  const talk = scripts.filter(hasTalk);
  return { talk: talk.length, order: runningOrder(day, [...talk, ...scripts.filter((s) => !hasTalk(s))]) };
}

// Is this line part of the talking (words on camera), and does it need its own
// shot afterwards? A B-roll line with words over it is both: the words are
// recorded with the talking (done), the picture is shot later (got).
export const lineTalks = (l) => !silent(l.say);
const lineShoots = (l) => l.tag !== "text" && Boolean((l.see || "").trim()) && (!lineTalks(l) || l.tag === "broll");

// Every shot left once the talking is done, card by card.
function cardShots(s) {
  const b = cleanBody(s.body), seen = {}, out = [];
  const add = (see, done, at, say = "") => {
    const n = norm(see); seen[n] = (seen[n] || 0) + 1;
    out.push({ key: shotKey(s.id, see, seen[n]), scriptId: s.id, card: s.title || "Untitled", spot: b.where.trim() || (isPhotos(s) ? "Photos" : ""), photo: isPhotos(s), see: see.trim(), say, done: Boolean(done), at });
  };
  b.scenes.forEach((sc, scene) => sc.lines.forEach((l, line) => {
    if (!lineShoots(l)) return;
    if (lineTalks(l)) add(l.see, l.got, { scene, line, shot: true }, l.say); else add(l.see, l.done, { scene, line });
  }));
  b.steps.forEach((st, step) => { const see = st.shot || st.do; if (silent(st.say) && see.trim()) add(see, st.done, { step }); });
  const got = new Set(b.broll_done);
  b.broll.forEach((x, broll) => add(x, got.has(x), { broll }));
  return out;
}

export const cleanShotOrder = (list) => (Array.isArray(list) ? list : []).slice(0, 600)
  .map((x) => ({ k: String(x?.k || "").slice(0, 220), spot: String(x?.spot || "").trim().slice(0, 80) })).filter((x) => x.k);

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
  for (const { k, spot } of order) if (by.has(k)) { out.push({ ...by.get(k), spot: spot || by.get(k).spot }); by.delete(k); }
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
