// A script the way a client reads it (2026-12-30, Brandon: "is this intuitive
// and user friendly, make it extremely user friendly for all of my clients
// from point A to Z"). No T-chart, versions, B-roll or draft tags: just what
// they say, what Brandon films, and whether they have said it looks good.
// Shared by the client's page, their print sheet, the Studio and the API.

import { cleanBody, saysSame, linksIn } from "./scripts";
import { stripEmph } from "./emphasis";

export const silent = (t) => !String(t || "").trim() || /^\(?\s*no talking\s*\)?\.?$/i.test(String(t).trim());
const wholeBracket = (t) => { const m = /^\[([^[\]]+)\]\.?$/.exec(stripEmph(String(t || "")).trim()); return m ? m[1].trim() : ""; };

// → [{ type, text, see, path }] in the order it is filmed.
//   say   words to say (path = where they live in the body, so they can be changed)
//   own   "[tell the story]": no set words, they say it their own way
//   ask   Brandon asks this, they answer
//   film  something Brandon films, nobody talks
//   text  words that show up on the screen
export function clientLines(kind, raw) {
  const b = cleanBody(raw);
  const interview = kind === "questions" || b.style === "questions";
  const out = [];
  const say = (text, see, path) => {
    const own = wholeBracket(text);
    out.push(interview && path[0] === "scenes" ? { type: "ask", text, see, path: null } : { type: own ? "own" : "say", text: own || text, see, path });
  };
  b.scenes.forEach((sc, i) => sc.lines.forEach((l, k) => {
    if (!silent(l.say)) say(l.say, l.see, ["scenes", i, "lines", k, "say"]);
    else if (l.see.trim()) out.push({ type: l.tag === "text" ? "text" : "film", text: l.see, see: "", path: null });
  }));
  b.steps.forEach((st, i) => {
    const see = st.do || st.shot;
    if (!silent(st.say)) say(st.say, see, ["steps", i, "say"]);
    else if (see.trim()) out.push({ type: "film", text: see, see: "", path: null });
  });
  b.questions.forEach((q) => { if (q.q.trim()) out.push({ type: "ask", text: q.q, see: "", path: null }); });
  // The opener and the closing line, unless the lines already say them.
  const spoken = out.filter((x) => x.type === "say").map((x) => x.text);
  const same = (x, y) => saysSame(x, y) || x.trim().toLowerCase() === y.trim().toLowerCase();
  if (!silent(b.hook) && !/^\[/.test(b.hook.trim()) && !spoken.slice(0, 1).some((t) => same(b.hook, t))) out.unshift({ type: "say", text: b.hook, see: "", path: ["hook"] });
  if (!silent(b.cta) && !spoken.slice(-1).some((t) => same(b.cta, t))) out.push({ type: "say", text: b.cta, see: "", path: ["cta"] });
  b.broll.forEach((x) => out.push({ type: "film", text: x, see: "", path: null }));
  return out;
}

// Lines of the same quiet type next to each other read as one short list.
export function clientBlocks(lines) {
  const out = [];
  for (const l of lines) {
    const last = out[out.length - 1];
    if ((l.type === "film" || l.type === "text" || l.type === "ask") && last?.type === l.type) last.items.push(l);
    else out.push({ type: l.type, items: [l] });
  }
  return out;
}

export const talks = (lines) => lines.some((l) => l.type === "say" || l.type === "own" || l.type === "ask");
export function talkLabel(kind, body, lines) {
  if (body?.style === "photos" || kind === "photos") return "Photos";
  if (lines.some((l) => l.type === "say" || l.type === "own")) return "Has words to say";
  return lines.some((l) => l.type === "ask") ? "Brandon asks, you answer" : lines.length ? "No talking" : "";
}

// What it is for, without the web links in it (those become buttons).
export const goalOf = (body) => ({ text: String(body?.goal || "").replace(/https?:\/\/\S+/g, "").trim(), links: linksIn(body?.goal) });

// Put new words where a line lives in the body. → a new body.
export function setWords(body, path, text) {
  const next = structuredClone(body);
  let at = next;
  for (const p of path.slice(0, -1)) at = at[p];
  at[path[path.length - 1]] = text;
  return next;
}
export const wordsAt = (body, path) => path.reduce((at, p) => at?.[p], body);

// "Looks good" (scripts.thread, { who: "client", good: true, key }). It counts
// only while the script still says what they approved: `key` is a fingerprint
// of the words, so a change by Brandon asks them to look again, and a tick or
// a status change does not.
export function wordsKey(script) {
  const text = JSON.stringify([script.title || "", clientLines(script.kind, { ...(script.body || {}), history: undefined }).map((l) => [l.type, l.text, l.see])]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${h.toString(36)}.${text.length}`;
}
const threadOf = (s) => (Array.isArray(s?.thread) ? s.thread : []);
export const notesOf = (s) => threadOf(s).filter((t) => !t.good);
export const isGood = (s) => { const g = threadOf(s).find((t) => t.good); return Boolean(g && g.key === wordsKey(s)); };
export const withoutGood = (thread) => (Array.isArray(thread) ? thread : []).filter((t) => !t.good);

// Where one script stands, for the client.
//   filmed · good (they said so) · reply (Brandon wrote back) · sent (their
//   note is with Brandon) · todo (still to read)
export function clientState(s) {
  if (s.status === "filmed" || s.status === "delivered") return "filmed";
  const t = threadOf(s).filter((x) => !x.sys);
  const last = t[t.length - 1];
  if (last && last.who === "brandon") return "reply";
  if (isGood(s)) return "good";
  // Still with Brandon until he has answered the note AND changed the script.
  if (last && last.who === "client" && !last.good && (!last.ok || last.key === wordsKey(s))) return "sent";
  return "todo";
}
export const needsClient = (s) => ["todo", "reply"].includes(clientState(s));
