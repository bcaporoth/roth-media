// The Money page (2026-12-11). Brandon: "ultimately, it needs to be connected
// to my Stripe so I can see what all is going on." READ ONLY: every Stripe
// call here is a GET. Nothing on this page charges, refunds or moves money.
//
//   Paid               card payments Stripe took in the month, plus bills
//                      he marked paid by hand (cash, check)
//   Owed now           open bills and balances that are due, from Studio
//   Coming later       booking balances not due yet (due 14 days before the date)
//   On its way to you  Stripe's balance and its bank deposits (payouts)
//
// shapeMoney() is pure so it can be checked without a Stripe key.

import { stripe, stripeConfigured } from "./stripe";
import { BOOKING_COLS, splitBookings } from "./money-view";
import { billFor, offerExpired } from "./agreements";
import { paidHow, selectPaid } from "./paid-by-hand";

const sum = (list, f) => list.reduce((n, x) => n + (f(x) || 0), 0);
const usdOnly = (list) => (list || []).filter((x) => x.currency === "usd");

// The month to show: "last" = the month before this one. Server time is New York.
export function monthRange(which, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth() - (which === "last" ? 1 : 0), 1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  return { start, end, key: start.getFullYear() + "-" + String(start.getMonth() + 1).padStart(2, "0"), label: start.toLocaleDateString("en-US", { month: "long", year: "numeric" }), isThis: which !== "last" };
}

export function shapeMoney({ charges = [], balance = null, payouts = [], handPaid = [], bills = [], bookings = [], stripeOk = true }) {
  const card = charges
    .filter((c) => c.status === "succeeded" && c.paid && c.currency === "usd")
    .map((c) => {
      const bt = c.balance_transaction && typeof c.balance_transaction === "object" ? c.balance_transaction : null;
      const cents = c.amount - (c.amount_refunded || 0);
      return {
        id: c.id, at: c.created * 1000, how: "card",
        name: c.billing_details?.name || c.metadata?.name || c.billing_details?.email || c.receipt_email || "A card payment",
        what: c.description || "",
        cents, refunded: c.amount_refunded || 0,
        fee: bt ? bt.fee : null,
      };
    })
    .filter((r) => r.cents > 0 || r.refunded > 0);
  const hand = handPaid.map((a) => ({ id: a.id, at: new Date(a.paid_at).getTime(), how: "hand", by: paidHow(a), name: a.client_name || a.client_email || "", what: billFor(a), cents: a.paid_cents || a.amount_cents || 0, refunded: 0, fee: 0 }));
  const paid = [...card, ...hand].sort((a, b) => b.at - a.at);
  const feesKnown = card.every((r) => r.fee !== null);
  const fees = feesKnown ? sum(card, (r) => r.fee) : null;

  const openBills = bills
    .filter((a) => a.kind !== "general" && a.amount_cents > 0 && !offerExpired(a) && (a.kind === "invoice" || a.status === "signed"))
    .map((a) => ({ id: a.id, name: a.client_name || a.client_email || "", email: String(a.client_email || "").toLowerCase(), what: a.kind === "invoice" ? "Bill" : "Signed, not paid yet", note: billFor(a), cents: a.amount_cents, at: new Date(a.created_at).getTime(), later: false }));
  const balances = splitBookings(bookings).owing.map((v) => ({ id: v.id, name: v.name || v.email, email: v.email, what: v.label, note: v.due, cents: v.owedCents, at: 0,
    // A wedding balance is due 14 days before the date. Until then it is "later", not owed today
    // (2026-12-11, Brandon on Sara's $1,250: "doesn't really count because it's so far away").
    later: v.state === "upcoming" || v.state === "unclear" }));
  const owed = [...openBills, ...balances.filter((r) => !r.later)];
  const later = balances.filter((r) => r.later);

  const pending = balance ? sum(usdOnly(balance.pending), (x) => x.amount) : 0;
  const available = balance ? sum(usdOnly(balance.available), (x) => x.amount) : 0;
  const deposits = payouts.filter((p) => p.currency === "usd").map((p) => ({ id: p.id, cents: p.amount, at: p.arrival_date * 1000, status: p.status }));
  const moving = deposits.filter((p) => p.status === "in_transit" || p.status === "pending");

  return {
    stripeOk,
    paid, paidCents: sum(paid, (r) => r.cents), cardCents: sum(card, (r) => r.cents), handCents: sum(hand, (r) => r.cents), fees,
    owed, owedCents: sum(owed, (r) => r.cents),
    later, laterCents: sum(later, (r) => r.cents),
    onWayCents: pending + available + sum(moving, (p) => p.cents), pending, available, moving,
    deposits: deposits.slice(0, 6),
  };
}

// Every charge in the range (Stripe pages 100 at a time; a small studio never needs more than a few pages).
async function listCharges(start, end) {
  const out = [];
  let after = "";
  for (let page = 0; page < 5; page++) {
    const q = `created[gte]=${Math.floor(start / 1000)}&created[lt]=${Math.floor(end / 1000)}&limit=100&expand[]=data.balance_transaction${after ? `&starting_after=${after}` : ""}`;
    const res = await stripe("GET", `/charges?${q}`);
    out.push(...(res.data || []));
    if (!res.has_more || !res.data?.length) break;
    after = res.data[res.data.length - 1].id;
  }
  return out;
}

export async function loadMoney(db, which) {
  const range = monthRange(which);
  const [billsRes, handRes, bookRes] = await Promise.all([
    db.from("agreements").select("id, kind, client_name, client_email, amount_cents, period, note, status, created_at").in("status", ["sent", "signed"]).order("created_at", { ascending: true }).then((r) => r, () => ({ data: [] })),
    selectPaid((cols) => db.from("agreements").select(cols).eq("status", "paid").gte("paid_at", range.start.toISOString()).lt("paid_at", range.end.toISOString()), "id, kind, client_name, client_email, amount_cents, paid_cents, paid_at, period, note, payment_intent").then((r) => r, () => ({ data: [] })),
    db.from("bookings").select(BOOKING_COLS).limit(500).then((r) => r, () => ({ data: [] })),
  ]);
  let charges = [], balance = null, payouts = [], stripeOk = false, stripeError = "";
  if (stripeConfigured) {
    try {
      [charges, balance, payouts] = await Promise.all([
        listCharges(range.start.getTime(), range.end.getTime()),
        stripe("GET", "/balance"),
        stripe("GET", "/payouts?limit=8").then((r) => r.data || []),
      ]);
      stripeOk = true;
    } catch (e) { stripeError = String(e.message || e).slice(0, 200); }
  }
  // "By hand" = marked paid in Studio with no Stripe payment behind it.
  const handPaid = (handRes.data || []).filter((a) => !a.payment_intent);
  // If Stripe did not answer, fall back to what Studio recorded so the page is never blank.
  const recorded = stripeOk ? [] : (handRes.data || []).filter((a) => a.payment_intent).map((a) => ({ id: a.id, status: "succeeded", paid: true, currency: "usd", amount: a.paid_cents || a.amount_cents, amount_refunded: 0, created: Math.floor(new Date(a.paid_at).getTime() / 1000), billing_details: { name: a.client_name }, description: a.period || "", balance_transaction: null }));
  const view = shapeMoney({ charges: stripeOk ? charges : recorded, balance, payouts, handPaid, bills: billsRes.data || [], bookings: bookRes.data || [], stripeOk });
  // Link names to client pages where the email is on the roster.
  const emails = [...new Set([...view.owed, ...view.later].map((r) => r.email).filter(Boolean))];
  const ids = {};
  if (emails.length) {
    const { data } = await db.from("clients").select("id, email").in("email", emails).then((r) => r, () => ({ data: [] }));
    for (const c of data || []) ids[String(c.email).toLowerCase()] = c.id;
  }
  view.owed = view.owed.map((r) => ({ ...r, clientId: ids[r.email] || "" }));
  view.later = view.later.map((r) => ({ ...r, clientId: ids[r.email] || "" }));
  // The month before, for the race against it. One number, no rows.
  const prev = { start: new Date(range.start.getFullYear(), range.start.getMonth() - 1, 1), end: range.start };
  let prevCents = null;
  try {
    const { data: prevPaid } = await db.from("agreements").select("paid_cents, amount_cents, payment_intent").eq("status", "paid").gte("paid_at", prev.start.toISOString()).lt("paid_at", prev.end.toISOString());
    const handPrev = (prevPaid || []).filter((a) => !a.payment_intent || !stripeOk).reduce((n, a) => n + (a.paid_cents || a.amount_cents || 0), 0);
    const cardPrev = stripeOk ? (await listCharges(prev.start.getTime(), prev.end.getTime())).filter((c) => c.status === "succeeded" && c.paid && c.currency === "usd").reduce((n, c) => n + c.amount - (c.amount_refunded || 0), 0) : 0;
    prevCents = handPrev + cardPrev;
  } catch {}
  const now = new Date();
  const daysLeft = range.isThis ? Math.max(0, Math.round((range.end.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000) - 1) : 0;
  return { ...view, prevCents, prevName: prev.start.toLocaleDateString("en-US", { month: "long" }), daysLeft, range: { label: range.label, isThis: range.isThis, key: range.key }, stripeConfigured, stripeError };
}
