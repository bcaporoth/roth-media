// Studio → Shoots → My plate (2026-12-11). Brandon: "I need to basically
// ensure I can see my projects, know when to work on them… a bunch of
// projects on my plate and I need to better organize." Then, after a first
// version with stages and money: "forget about the financial part… planning,
// calendaring, monitoring, making sure that I don't miss any projects and
// that I can very easily add them, take them away, edit them."
//
// So: his week on top (free hours only), every open project underneath.
//   A project is either a shoot from the Shoots table, or a job he typed in
//   here ("task": a website, an edit-only job), kept by lib/plate-server.js.
//   stage  shoot — a shoot with a date still ahead (sits on its day)
//          plan  — a shoot with no date yet
//          edit  — a shoot that has happened and is not delivered
//          todo  — a typed-in job that is not done
//   edit + todo are "work": each gets a work day inside his free hours. He
//   can move it (state.work[key] = "YYYY-MM-DD"); otherwise it is handed the
//   next free day, most urgent first, one per day, never on a shoot day.
// Pure: no database, no clock of its own (pass `now`). No money here.

import { deliveryState, todayEastern, addDays } from "./delivery.js";

// Brandon's free hours for project work (his words, 2026-12-11): Monday 10–3,
// Wednesday 11–3, Friday 10–3, Tuesday free after 9, Thursday after 10.
// Tuesday and Thursday end at 3 because training is 3–6. 0 = Sunday.
export const WORK_HOURS = { 1: [10, 15], 2: [9, 15], 3: [11, 15], 4: [10, 15], 5: [10, 15] };

export const weekday = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const dayWords = (key) => new Date(`${key}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const hour12 = (h) => `${h % 12 || 12}`;
export const hoursWords = (key) => { const w = WORK_HOURS[weekday(key)]; return w ? `${hour12(w[0])} to ${hour12(w[1])}` : ""; };
const easternHour = (now) => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", hour: "2-digit" }).format(now));
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));

export function plate(shoots, state = {}, now = new Date()) {
  const today = todayEastern(now);
  const hidden = state.hidden && typeof state.hidden === "object" ? state.hidden : {};
  const live = (shoots || []).filter((s) => s && s.status !== "cancelled" && !hidden[s.id]);
  const shootDays = new Set(live.filter((s) => s.date).map((s) => s.date));
  for (const t of Array.isArray(state.tasks) ? state.tasks : []) if (t && !t.done_at && isDay(t.shoot)) shootDays.add(t.shoot);
  const items = [];
  for (const s of live) {
    const d = deliveryState(s, now);
    const row = { key: s.id, type: "shoot", title: s.title || "Shoot", client: s.client_name || "" };
    if (!d.applies) {
      items.push(s.date ? { ...row, stage: "shoot", dateKey: s.date } : { ...row, stage: "plan" });
      continue;
    }
    if (!d.final || !d.final.open) continue; // delivered: off the plate
    items.push({ ...row, stage: "edit", shot: s.date || "", dueKey: d.final.due ? todayEastern(d.final.due) : "" });
  }
  for (const t of Array.isArray(state.tasks) ? state.tasks : []) {
    if (!t || t.done_at) continue;
    // A typed-in job can have a shoot day. No due date given: two weeks after the shoot, like a business shoot.
    const shootKey = isDay(t.shoot) ? t.shoot : "";
    items.push({ key: t.id, type: "task", stage: "todo", title: t.title || "Project", client: t.client || "", shootKey, dueKey: isDay(t.due) ? t.due : shootKey ? addDays(shootKey, 14) : "" });
  }

  // Work days. A day he picked stands while it is today or ahead.
  const work = items.filter((i) => i.stage === "edit" || i.stage === "todo");
  const picked = state.work && typeof state.work === "object" ? state.work : {};
  const taken = new Set();
  for (const i of work) {
    const day = picked[i.key];
    if (isDay(day) && day >= today) { i.workKey = day; i.moved = true; taken.add(day); }
  }
  const free = [];
  for (let n = 0; free.length < 40 && n < 150; n++) {
    const key = addDays(today, n);
    const win = WORK_HOURS[weekday(key)];
    if (!win || shootDays.has(key)) continue;
    if (n === 0 && easternHour(now) >= win[1] - 1) continue;
    free.push(key);
  }
  // Most urgent first; a job with its own shoot day is never worked on before that day.
  const open = free.filter((k) => !taken.has(k));
  for (const i of work.filter((x) => !x.workKey).sort((a, b) => (a.dueKey || "9999").localeCompare(b.dueKey || "9999"))) {
    const n = open.findIndex((k) => !i.shootKey || k > i.shootKey);
    i.workKey = n < 0 ? "" : open.splice(n, 1)[0];
  }

  for (const i of items) {
    i.late = Boolean(i.dueKey && i.dueKey < today);
    i.afterDue = Boolean(!i.late && i.dueKey && i.workKey && i.workKey > i.dueKey);
    i.sortKey = i.stage === "plan" ? "9999" : i.stage === "shoot" ? i.dateKey : i.dueKey || i.workKey || "9998";
  }
  items.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  return { today, items, free: free.slice(0, 12), late: items.filter((i) => i.late).length };
}
