// Everything is a project (2026-12-17, Brandon: "everything I do is a project"
// and clients "should be able to see past, present and future" ones).
// A project is a shoot_days row. Its gallery, quote, bills and forms point at
// it (galleries.day_id, agreements.day_id, a waiting quote's utm.day_id;
// supabase/projects-everywhere.sql). This file sorts projects into Coming up,
// Now and Done, and hangs each one's things off it.

// Coming up, Now or Done, for one project.
//   Done: delivered, or its date is long past (an old one never left open).
//   Coming up: dated after today and not filmed yet.
//   Now: everything else (no date yet, today, being edited).
export function phaseOf(day, today = new Date().toISOString().slice(0, 10)) {
  if (day.status === "delivered") return "done";
  const d = day.date || "";
  if (d && d > today && (day.status === "planning" || day.status === "locked")) return "next";
  if (d && d < today) {
    const old = new Date(Date.parse(today + "T12:00:00Z") - 45 * 86400000).toISOString().slice(0, 10);
    if (d < old) return "done";
  }
  return "now";
}

export const PHASES = [
  ["now", "Now"],
  ["next", "Coming up"],
  ["done", "Done"],
];

// days: listDays(…, { forClient: true }). galleries: hosted galleries with
// day_id. items: loadPortalAgreements rows (each has `day` and `money`).
// → [{ key, label, projects: [{ ...day, galleries, bills, forms }] }], empty groups left out.
export function groupProjects(days = [], { galleries = [], items = [] } = {}, today) {
  const out = { now: [], next: [], done: [] };
  for (const d of days) {
    const mine = items.filter((x) => x.day === d.id);
    out[phaseOf(d, today)].push({
      ...d,
      galleries: galleries.filter((g) => g.day_id === d.id),
      bills: mine.filter((x) => x.money),
      forms: mine.filter((x) => !x.money),
    });
  }
  // Coming up: soonest first. Now and Done: newest first.
  out.next.sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  return PHASES.map(([key, label]) => ({ key, label, projects: out[key] })).filter((g) => g.projects.length);
}

// What a project card says under its name, in a few words.
export function projectLine(p) {
  const bits = [];
  if (p.galleries?.length) bits.push(p.galleries.length === 1 ? "Gallery" : `${p.galleries.length} galleries`);
  const owe = (p.bills || []).filter((x) => x.state === "todo").length;
  if (owe) bits.push(owe === 1 ? "1 to pay" : `${owe} to pay`);
  else if (p.bills?.length) bits.push(p.bills.length === 1 ? "Quote" : `${p.bills.length} bills`);
  const sign = (p.forms || []).filter((x) => x.state === "todo").length;
  if (sign) bits.push(sign === 1 ? "1 form to sign" : `${sign} forms to sign`);
  else if (p.forms?.length) bits.push(p.forms.length === 1 ? "Form" : `${p.forms.length} forms`);
  if (p.scripts) bits.push(`${p.scripts} script${p.scripts === 1 ? "" : "s"}`);
  return bits.join(" · ");
}
