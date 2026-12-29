// A started monthly plan, read live from Stripe, and the two things that can
// be done to it (2026-12-11, Brandon: "how would they go about canceling?…
// i need there to be one for me and them, a professionally thought out way").
//
//   Client:  a "Your plan" card on their portal home. Its buttons open Stripe's
//            own secure page, already signed in as them, where they change the
//            card or stop the plan. Stopping always runs to the end of the month
//            they paid for. Month to month, no minimum.
//   Brandon: "Stop this plan" on the client's page (same end-of-month stop),
//            and "Keep it going" to undo it before that day.
//   Both:    the morning email says so the day a plan is stopped or a card fails.
//
// A plan's Stripe subscription id lives in agreements.payment_intent ("sub_…").

import { stripe, stripeConfigured } from "./stripe";
import { isUpkeepPlan, money } from "./agreements";

const SUB_RE = /^sub_[A-Za-z0-9]+$/;
const dayLong = (sec) => new Date(sec * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" });

// Pure: one agreement row + its Stripe subscription → what to show.
// state: active · stopping · failed · stopped · unknown
export function planView(a, sub) {
  const tier = (String(a.note || "").match(/^Tier \d/) || [])[0] || "";
  const base = { id: a.id, name: a.client_name || "", email: String(a.client_email || "").toLowerCase(), title: [isUpkeepPlan(a) ? "Website upkeep" : "Monthly plan", tier, a.business].filter(Boolean).join(" · "), amount: money(a.amount_cents), cents: a.amount_cents };
  if (!sub) return { ...base, state: "unknown", line: "", end: null, stoppedAt: null };
  const endSec = sub.current_period_end || sub.items?.data?.[0]?.current_period_end || sub.cancel_at || null;
  const end = endSec ? dayLong(endSec) : "";
  const stoppedAt = sub.canceled_at ? sub.canceled_at * 1000 : null;
  if (sub.status === "canceled") return { ...base, state: "stopped", line: `Stopped${sub.ended_at ? ` ${dayLong(sub.ended_at)}` : ""}. Nothing more is charged.`, end: null, stoppedAt };
  if (sub.status === "past_due" || sub.status === "unpaid") return { ...base, state: "failed", line: "The card did not go through. The plan is on hold until it is updated.", end, stoppedAt };
  if (sub.cancel_at_period_end || sub.cancel_at) return { ...base, state: "stopping", line: `Stopping. The last day is ${end}. Nothing is charged after that.`, end, stoppedAt };
  if (sub.status === "active" || sub.status === "trialing") return { ...base, state: "active", line: `Next charge ${end}. It renews by itself each month.`, end, stoppedAt: null };
  return { ...base, state: "unknown", line: "", end, stoppedAt };
}

// Started plans (paid, with a subscription), each with its live Stripe state.
// email: one client's; omit for everyone (the morning email).
export async function loadPlans(db, email = "") {
  if (!stripeConfigured) return [];
  let q = db.from("agreements").select("id, client_name, client_email, business, amount_cents, note, payment_intent").eq("kind", "plan").eq("status", "paid").like("payment_intent", "sub_%").limit(100);
  if (email) q = q.ilike("client_email", email);
  const { data, error } = await q;
  if (error || !data?.length) return [];
  return Promise.all(data.filter((a) => SUB_RE.test(a.payment_intent)).map(async (a) => {
    const sub = await stripe("GET", `/subscriptions/${a.payment_intent}`).catch(() => null);
    return planView(a, sub);
  }));
}

async function planRow(db, id) {
  if (!/^[0-9a-f-]{36}$/.test(String(id || ""))) return null;
  const { data } = await db.from("agreements").select("id, client_name, client_email, business, amount_cents, note, payment_intent, kind, status").eq("id", id).maybeSingle();
  return data && data.kind === "plan" && SUB_RE.test(data.payment_intent || "") ? data : null;
}

// Brandon's button. stop=true: ends at the close of the month already paid for
// (never a refund, never an instant cut-off). stop=false undoes it before that day.
export async function setPlanStop(db, id, stop) {
  if (!stripeConfigured) throw new Error("Stripe is not connected here");
  const row = await planRow(db, id);
  if (!row) throw new Error("That plan isn't here any more");
  const cur = await stripe("GET", `/subscriptions/${row.payment_intent}`);
  if (cur.status === "canceled") throw new Error("That plan has already ended");
  const sub = await stripe("POST", `/subscriptions/${row.payment_intent}`, { cancel_at_period_end: Boolean(stop) });
  return planView(row, sub);
}

// The client's own door into Stripe's page, already signed in as them.
// Returns "" when it can't be made; the caller falls back to /billing (email + code).
export async function planPortalUrl(db, id, email) {
  if (!stripeConfigured) return "";
  const row = await planRow(db, id);
  if (!row || String(row.client_email || "").toLowerCase() !== String(email || "").toLowerCase()) return "";
  const sub = await stripe("GET", `/subscriptions/${row.payment_intent}`);
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
  if (!customer) return "";
  const list = await stripe("GET", "/billing_portal/configurations?active=true&limit=100");
  const conf = (list.data || []).find((c) => c.metadata?.app === "roth-media");
  if (!conf) return "";
  const session = await stripe("POST", "/billing_portal/sessions", { customer, configuration: conf.id, return_url: "https://rothmediaco.com/portal" });
  return session.url || "";
}

// Morning email: a plan stopped since yesterday's email, or a card that failed.
export function planAlerts(plans, now = Date.now()) {
  const out = [];
  for (const p of plans) {
    if (p.state === "failed") out.push(`${p.name} — ${p.amount} a month. Their card did not go through. Stripe keeps trying; a text from you helps.`);
    else if ((p.state === "stopping" || p.state === "stopped") && p.stoppedAt && now - p.stoppedAt < 26 * 3600 * 1000) out.push(`${p.name} stopped their plan (${p.amount} a month).${p.end ? ` Their last day is ${p.end}.` : ""} Nothing is charged after that.`);
  }
  return out;
}
