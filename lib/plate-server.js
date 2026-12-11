// Where My plate keeps what the Shoots table has no place for: the jobs
// Brandon types in himself, and the work day he moved a project to.
// One submissions row (kind "plate", utm = { tasks, work }), no table change,
// the same pattern as lib/project-colors.js. The kind is kept out of the
// Inbox, Stats and the morning email.
//   tasks: [{ id, title, client, shoot: "YYYY-MM-DD" | "", due: "YYYY-MM-DD" | "", done_at }]
//   work:  { <shoot id or task id>: "YYYY-MM-DD" }
//   hidden: { <shoot id>: when } — taken off the plate, the shoot itself untouched

import crypto from "node:crypto";

const KEY = "studio:plate";
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "");

function clean(utm) {
  const tasks = (Array.isArray(utm?.tasks) ? utm.tasks : []).slice(0, 300).map((t) => ({
    id: clip(t.id, 40).replace(/[^a-z0-9-]/gi, ""), title: clip(t.title, 120), client: clip(t.client, 120), shoot: day(t.shoot), due: day(t.due), done_at: t.done_at || null,
  })).filter((t) => t.id && t.title);
  const work = {};
  for (const [k, v] of Object.entries(utm?.work && typeof utm.work === "object" ? utm.work : {}).slice(0, 600)) if (day(v)) work[clip(k, 40)] = v;
  // Shoots he took off the plate without marking them delivered (test days, his own days).
  const hidden = {};
  for (const [k, v] of Object.entries(utm?.hidden && typeof utm.hidden === "object" ? utm.hidden : {}).slice(0, 600)) if (v) hidden[clip(k, 40)] = String(v).slice(0, 30);
  // His own money goal for a month, in cents (Money page, 2026-12-11). 0 = none set.
  const goal = Math.max(0, Math.min(100000000, Math.round(Number(utm?.goal) || 0)));
  // Tax money he says he put away, by month, in cents (lib/tax-set-aside.js).
  const tax = {};
  for (const [k, v] of Object.entries(utm?.tax && typeof utm.tax === "object" ? utm.tax : {}).slice(0, 240)) {
    const n = Math.round(Number(v) || 0);
    if (/^\d{4}-\d{2}$/.test(k) && n > 0 && n < 100000000) tax[k] = n;
  }
  return { tasks, work, hidden, goal, tax };
}

export async function loadPlateState(db) {
  const { data } = await db.from("submissions").select("id, utm").eq("kind", "plate").eq("email", KEY).order("created_at", { ascending: true }).limit(1);
  const row = (data || [])[0];
  return { id: row?.id || null, ...clean(row?.utm) };
}

async function save(db, cur, next) {
  const utm = clean({ goal: cur.goal, tax: cur.tax, ...next }); // the goal and the tax marks ride along with every other change
  if (cur.id) {
    const { error } = await db.from("submissions").update({ utm, updated_at: new Date().toISOString() }).eq("id", cur.id).eq("kind", "plate");
    if (error) throw new Error(error.message);
  } else {
    const { error } = await db.from("submissions").insert({ kind: "plate", email: KEY, subject: "Studio: My plate", summary: "Projects typed in on My plate and their work days", utm, status: "archived", fields: [], source_path: "/portal/admin/plate" });
    if (error) throw new Error(error.message);
  }
  return utm;
}

// One change at a time. Throws a plain sentence when the input is wrong.
export async function changePlate(db, body) {
  const cur = await loadPlateState(db);
  const tasks = cur.tasks.map((t) => ({ ...t }));
  const work = { ...cur.work };
  const hidden = { ...cur.hidden };
  const find = () => { const t = tasks.find((x) => x.id === body.id); if (!t) throw new Error("That project isn't here any more"); return t; };
  if (body.action === "add" || body.action === "edit") {
    const title = clip(body.title, 120);
    if (!title) throw new Error("Give the project a name");
    if (body.due && !day(body.due)) throw new Error("Pick the due date again");
    if (body.shoot && !day(body.shoot)) throw new Error("Pick the shoot day again");
    if (body.action === "add") tasks.push({ id: `t${crypto.randomBytes(6).toString("hex")}`, title, client: clip(body.client, 120), shoot: day(body.shoot), due: day(body.due), done_at: null });
    else Object.assign(find(), { title, client: clip(body.client, 120), shoot: day(body.shoot), due: day(body.due) });
  } else if (body.action === "remove") {
    find();
    delete work[body.id];
    return save(db, cur, { tasks: tasks.filter((t) => t.id !== body.id), work, hidden });
  } else if (body.action === "done") {
    find().done_at = body.undo ? null : new Date().toISOString();
  } else if (body.action === "move") {
    const key = clip(body.key, 40);
    if (!key) throw new Error("Bad request");
    if (body.day === "" || body.day == null) delete work[key];
    else if (day(body.day)) work[key] = body.day;
    else throw new Error("Pick the day again");
  } else if (body.action === "hide") {
    const key = clip(body.key, 40);
    if (!key) throw new Error("Bad request");
    if (body.undo) delete hidden[key]; else hidden[key] = new Date().toISOString();
  } else if (body.action === "goal") {
    const dollars = Number(body.dollars);
    if (!Number.isFinite(dollars) || dollars < 0 || dollars > 1000000) throw new Error("Type the goal as a number, like 3000");
    return save(db, cur, { tasks, work, hidden, goal: Math.round(dollars * 100) });
  } else if (body.action === "tax") {
    // "I put it away" for one month. cents 0 takes the mark back.
    const month = String(body.month || ""), cents = Math.round(Number(body.cents));
    if (!/^\d{4}-\d{2}$/.test(month) || !Number.isFinite(cents) || cents < 0 || cents > 99999999) throw new Error("Bad request");
    const tax = { ...(cur.tax || {}) };
    if (cents) tax[month] = cents; else delete tax[month];
    return save(db, cur, { tasks, work, hidden, tax });
  } else throw new Error("Bad request");
  return save(db, cur, { tasks, work, hidden });
}
