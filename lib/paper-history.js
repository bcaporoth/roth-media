// What has happened to one invoice or agreement so far (2026-12-23, Brandon:
// "this process very transparent on both ends"). Studio → Billing → Invoices
// shows all of it; the client's own page shows the same list without the
// "opened" lines. Emailed and opened are kept on agreements.history
// (supabase/invoice-history.sql); until that has run they are simply not saved.

import { paidHow } from "./paid-by-hand";

const HOUR = 3600000;

// Never throws: a missed note must not stop an email or a page.
export async function logPaper(db, id, what, by = "client") {
  try {
    const { data, error } = await db.from("agreements").select("history").eq("id", id).maybeSingle();
    if (error || !data || !Array.isArray(data.history)) return;
    const last = data.history.filter((h) => h.what === what).at(-1);
    if (what === "opened" && last && Date.now() - new Date(last.at).getTime() < 12 * HOUR) return; // one a visit, not one a reload
    await db.from("agreements").update({ history: [...data.history, { at: new Date().toISOString(), what, by }].slice(-60) }).eq("id", id);
  } catch {}
}

export const lastOf = (row, what) => (Array.isArray(row?.history) ? row.history.filter((h) => h.what === what).at(-1)?.at || "" : "");

// A proposal nobody has signed yet, for Studio.
export const proposalSteps = (q) => [[q.sentAt || q.createdAt, "Proposal made"], [q.viewedAt, "They opened the proposal"]].filter(([at]) => at).map(([at, text]) => ({ at, text }));

// → [{ at, text }], oldest first. q: the proposal it came from, if any.
export function paperSteps(row, q = null, { client = false } = {}) {
  const you = client ? "you" : "them", invoice = row.kind === "invoice" || !row.sign_required;
  const out = [];
  const add = (at, text) => { if (at) out.push({ at: new Date(at).toISOString(), text }); };
  if (q) {
    add(q.sentAt, "Proposal made");
    if (!client) add(q.viewedAt, "They opened the proposal");
    add(q.signedAt, `Agreement signed by ${q.signedName}`);
    if (q.payBy === "check") add(q.checkAt, client ? "You chose to pay by check" : "They chose to pay by check");
  }
  // Signing makes the bill in the same moment; list it after the signature.
  add(q?.signedAt && q.signedAt > new Date(row.created_at).toISOString() ? q.signedAt : row.created_at, invoice ? "Invoice made" : "Agreement made");
  if (!q) add(row.signed_at, `Signed by ${row.signed_name}`);
  for (const h of Array.isArray(row.history) ? row.history : []) {
    if (h.what === "emailed") add(h.at, h.by === "client" && !client ? "They emailed themselves a copy" : `Emailed to ${you}`);
    if (h.what === "edited") add(h.at, client ? "Invoice updated" : "You changed the invoice");
    if (h.what === "opened" && !client) add(h.at, `They opened the ${invoice ? "invoice" : "agreement"}`);
  }
  out.sort((a, b) => a.at.localeCompare(b.at));
  // Last on purpose: a check is dated by the day it came in, not the minute.
  if (row.status === "paid") { const how = paidHow(row); add(row.paid_at, how ? `Paid: ${how}` : "Paid"); }
  return out;
}

// One line for where an invoice stands, for Studio.
export function invoiceState(row, q = null) {
  if (row.status === "paid") return { tone: "done", label: "Paid" };
  if (q?.payBy === "check") return { tone: "wait", label: "Waiting on their check" };
  if (lastOf(row, "opened")) return { tone: "wait", label: "Opened, not paid yet" };
  if (lastOf(row, "emailed")) return { tone: "", label: "Emailed, not opened yet" };
  return { tone: "", label: "Not paid yet" };
}
