// Book-it-now: price a quote from lib/packages.js, then record a paid Stripe
// Checkout session as a booking (idempotent — the webhook and the /booked
// page can both call it).

import crypto from "node:crypto";
import { CATEGORIES, PACKAGES, addonsFor, money } from "./packages";
import { bestDeal, dealTotal, freebie } from "./deals";
import { RETAINER_RATE } from "./payments";
import { RETAINER_NOTE } from "./retainer-note";
import { adminConfigured, supabaseAdmin } from "./supabase-admin";
import { stripe } from "./stripe";
import { resendConfigured, sendEmail } from "./resend";
import { LEAD_ALERT_TO, LEAD_SMS_TO, leadAlertEmail } from "./studio-emails";
import { firstName } from "./client-email";
import { UPKEEP_AFTER, UPKEEP_NOTE } from "./agreements";
import { packageName } from "./quotes";
import { getQuote, getQuoteByBill, patchQuote } from "./quotes-server";

// Weddings: 50% holds the date (terms). Everything else is small enough to pay in full.
export const RETAINER_CATEGORIES = new Set(["wedding"]);

// list = full price; total = after the best deal (lib/deals.js). now = when
// the deal is judged (a paid session uses the moment it was created).
// payFull: a wedding paid in full at booking (no retainer) — earns the paid-in-full bonus.
export function priceQuote({ category, packageId, addons = [], code = "", payFull = false, now = Date.now() }) {
  const cat = CATEGORIES.find((c) => c.id === category);
  const pkg = cat && (PACKAGES[category] || []).find((p) => p.id === packageId);
  if (!cat || !pkg) return null;
  const wanted = new Set(Array.isArray(addons) ? addons.map(String) : []);
  const chosen = addonsFor(category, pkg).filter((a) => wanted.has(a.id) && !a.from);
  const deal = bestDeal({ category, packageId, code, now });
  // An included add-on (lib/deals.js FREEBIES) rides along whether or not they ticked it.
  const inRetainer = RETAINER_CATEGORIES.has(category);
  const free = freebie({ code, category, packageId, payFull: payFull && inRetainer, now });
  if (free && !chosen.some((a) => a.id === free.addon)) {
    const add = addonsFor(category, pkg).find((a) => a.id === free.addon && !a.from);
    if (add) chosen.push(add);
  }
  const list = pkg.price + chosen.reduce((s, a) => s + a.price, 0);
  const freeValue = free ? chosen.find((a) => a.id === free.addon)?.price || 0 : 0;
  const total = dealTotal([pkg, ...chosen], deal, free);
  // What the deal was taken off (travel, web, and ads are never discounted; nor is the free add-on).
  const dealBase = [pkg, ...chosen].filter((i) => !i.noDeal && !(free && i.id === free.addon)).reduce((s, i) => s + i.price, 0);
  const mode = inRetainer && !payFull ? "retainer" : "full";
  const dueToday = mode === "retainer" ? Math.round(total * RETAINER_RATE) : total;
  const discount = list - total;
  return {
    cat, pkg, chosen, list, dealBase,
    deal: discount > freeValue ? deal : null,
    free, freeValue,
    dealDiscount: discount - freeValue,
    discount, total, mode, dueToday, payFull: Boolean(payFull && inRetainer),
  };
}

// The newest unsettled retainer for this email — the balance is whatever's
// left on it, so a deal taken on the retainer carries through.
export async function openRetainer(email) {
  const e = String(email || "").trim().toLowerCase();
  if (!adminConfigured || !e) return null;
  const { data } = await supabaseAdmin().from("bookings").select("id, total_cents, paid_cents, package_name, promo_code").eq("email", e).eq("mode", "retainer").neq("status", "complete").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data && data.total_cents > data.paid_cents ? data : null;
}

export function bookingLabel(q) {
  return `${q.pkg.name}${q.chosen.length ? " + " + q.chosen.map((a) => a.name).join(", ") : ""}`;
}

// session: a Stripe Checkout Session (payment_status = paid).
export async function recordBooking(session) {
  if (!adminConfigured || !session || session.payment_status !== "paid") return { ok: false, reason: "unpaid" };
  const db = supabaseAdmin();
  if (session.metadata?.mode === "balance") return recordBalance(db, session);
  if (session.metadata?.kind === "month") return recordMonth(db, session);
  if (session.metadata?.kind === "agreement") return recordAgreement(db, session);
  const { data: existing } = await db.from("bookings").select("id").eq("stripe_session_id", session.id).maybeSingle();
  if (existing) return { ok: true, id: existing.id, duplicate: true };

  const m = session.metadata || {};
  const email = String(session.customer_details?.email || session.customer_email || "").toLowerCase();
  const q = priceQuote({ category: m.category, packageId: m.package, addons: (m.addons || "").split(",").filter(Boolean), code: m.code, payFull: m.pay_full === "1", now: Number(session.created || 0) * 1000 || Date.now() });
  const name = String(m.name || session.customer_details?.name || "").trim();
  const phone = String(m.phone || session.customer_details?.phone || "").trim();
  const paidCents = Number(session.amount_total || 0);
  // The deal is baked into the price at checkout; total = what they owe in all.
  const totalCents = Number(m.total) > 0 ? Math.round(Number(m.total) * 100) : q ? q.total * 100 : paidCents;
  const discountCents = (Number(m.discount) || q?.discount || 0) * 100 + Number(session.total_details?.amount_discount || 0);
  const promo = String(m.deal || m.promo || "");

  const row = {
    stripe_session_id: session.id,
    payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || "",
    category: m.category || "",
    package_id: m.package || "",
    package_name: q?.pkg.name || m.package || "",
    addons: q ? q.chosen.map((a) => ({ id: a.id, name: a.name, price: a.price })) : [],
    total_cents: totalCents,
    paid_cents: paidCents,
    discount_cents: discountCents,
    mode: m.mode || q?.mode || "full",
    name, email, phone,
    event_date: String(m.date || ""),
    where_text: String(m.where || ""),
    notes: [m.notes, m.intake].filter(Boolean).join("\n"),
    promo_code: promo,
    status: "paid",
  };
  const { data: booking, error } = await db.from("bookings").insert(row).select("id").single();
  if (error) return { ok: false, reason: error.message };

  // Roster: they're a client now (portal login can be set from Studio → Clients).
  if (email) {
    try {
      const { data: c } = await db.from("clients").select("id, name, phone").eq("email", email).maybeSingle();
      if (!c) await db.from("clients").insert({ email, name, phone });
      else if ((!c.name && name) || (!c.phone && phone)) await db.from("clients").update({ name: c.name || name, phone: c.phone || phone }).eq("id", c.id);
    } catch {}
  }

  const label = q ? bookingLabel(q) : row.package_name;

  // Website plan: checkout saved their card; the monthly plan starts itself.
  const monthly = Number(m.monthly || 0);
  let planNote = "";
  if (monthly > 0) {
    try { planNote = `${money(monthly)}/month, first charge in 30 days (${await startMonthlyPlan(session, monthly)})`; }
    catch (e) { planNote = `NOT started (${e.message}) — set it up in Stripe`; }
  }
  const fields = [
    ["what it's for", q?.cat.title || row.category],
    ["package", label],
    ["paid today", money(paidCents / 100)],
    ["full price", `${money(row.total_cents / 100)}${discountCents ? ` (${money(discountCents / 100)} off${promo ? ` · ${promo}` : ""})` : ""}`],
    row.mode === "retainer" ? ["balance due", `${money(Math.max(0, row.total_cents / 100 - paidCents / 100))} — 14 days before the date`] : null,
    ["name", name], ["email", email], ["phone", phone],
    ["website plan", planNote],
    ["date", row.event_date], ["where", row.where_text], ["shoot details", String(m.intake || "")], ["anything else", String(m.notes || "")],
  ].filter((r) => r && String(r[1] || "").trim());

  // Studio inbox: lands as a booked lead.
  try {
    await db.from("submissions").insert({
      kind: "booking", name, email, phone,
      subject: `Booked — ${name || email} · ${label} · ${money(paidCents / 100)} paid`,
      summary: `${q?.cat.title || row.category} · ${label} · ${money(paidCents / 100)} paid`,
      fields, status: "booked", source_path: "/booked",
    });
  } catch {}

  // Nothing automated messages the client: Brandon's alert carries the
  // confirmation, written out, one tap to open in his own Messages / Mail.
  const fn = firstName(name, email) || "there";
  const owes = Math.max(0, row.total_cents / 100 - paidCents / 100);
  const next = row.mode === "retainer"
    ? `Your ${money(paidCents / 100)} retainer holds the date. The balance, ${money(owes)}, is due 14 days before, and I'll send you the link.`
    : `You're paid in full, ${money(paidCents / 100)}. Nothing else to do.`;
  const plan = monthly ? ` Your ${money(monthly)}/month website plan starts in 30 days; manage or cancel it anytime at rothmediaco.com/billing.` : "";
  const confirm = {
    subject: `You're booked: ${label}`,
    body: `Hi ${fn},\n\nYou're booked: ${label}.${row.event_date ? ` ${row.event_date}.` : ""}\n\n${next}${plan}\n\nI'll call you within 24 hours to nail down the plan. Stripe emailed your receipt separately.\n\nThe short version of the fine print is at rothmediaco.com/terms. ${RETAINER_NOTE}\n\nTalk soon,\nBrandon\nReach me at brandon@rothventures.co`,
    text: `Hey ${fn}, it's Brandon. You're officially booked: ${label}. ${next}${plan} I'll call within 24 hours to plan it out!`,
  };

  if (resendConfigured) {
    try { await sendEmail({ to: LEAD_ALERT_TO, ...leadAlertEmail({ kind: "booking", name, email, phone, confirm, subject: `💸 Booked — ${name || email} · ${label} · ${money(paidCents / 100)}`, summary: `${label} · ${money(paidCents / 100)} paid`, fields }) }); } catch {}
    if (LEAD_SMS_TO) { try { await sendEmail({ to: LEAD_SMS_TO, subject: "Booked", text: `${name || email} booked ${label} — ${money(paidCents / 100)} paid${row.event_date ? ` · ${row.event_date}` : ""}` }); } catch {} }
  }
  return { ok: true, id: booking.id };
}

// The card from checkout pays a monthly plan (the website add-on) starting in
// 30 days. Clients manage or cancel it themselves at /billing.
async function startMonthlyPlan(session, dollars) {
  const id = (x) => (typeof x === "string" ? x : x?.id || "");
  const customer = id(session.customer);
  if (!customer) throw new Error("no Stripe customer on the payment");
  const pi = await stripe("GET", `/payment_intents/${id(session.payment_intent)}`);
  const pm = id(pi.payment_method);
  if (!pm) throw new Error("no saved card");
  const key = `website-monthly-${dollars}`;
  const found = await stripe("GET", `/prices?lookup_keys[]=${key}&active=true&limit=1`);
  const price = found.data?.[0] || (await stripe("POST", "/prices", { currency: "usd", unit_amount: dollars * 100, recurring: { interval: "month" }, lookup_key: key, product_data: { name: "Website plan" } }));
  const sub = await stripe("POST", "/subscriptions", { customer, items: [{ price: price.id }], default_payment_method: pm, trial_period_days: UPKEEP_AFTER, metadata: { booking_session: session.id } }, `website-plan-${session.id}`);
  return sub.id;
}

// A balance payment settles the retainer booking it belongs to. No new
// booking row; the inbox row (tagged with the Stripe session) keeps it
// from being recorded twice. Brandon is told; he tells the client himself.
async function recordBalance(db, session) {
  const { data: seen } = await db.from("submissions").select("id").eq("utm->>stripe_session", session.id).maybeSingle();
  if (seen) return { ok: true, duplicate: true };
  const m = session.metadata || {};
  const email = String(session.customer_details?.email || session.customer_email || "").toLowerCase();
  const name = String(m.name || session.customer_details?.name || "").trim();
  const paid = Number(session.amount_total || 0) / 100;
  const q = priceQuote({ category: m.category, packageId: m.package, addons: (m.addons || "").split(",").filter(Boolean) });
  const label = q ? bookingLabel(q) : m.package || "booking";

  let matched = false;
  const b = m.booking ? (await db.from("bookings").select("id, total_cents, paid_cents").eq("id", m.booking).maybeSingle()).data : await openRetainer(email);
  if (b) {
    await db.from("bookings").update({ paid_cents: b.paid_cents + Number(session.amount_total || 0), status: "complete" }).eq("id", b.id);
    matched = true;
  }
  const fields = [
    ["package", label], ["balance paid", money(paid)], ["name", name], ["email", email],
    ["matched to a retainer booking", matched ? "yes — marked paid in full" : "no — retainer wasn't paid through the site, check Stripe"],
  ];
  const subject = `Balance paid — ${name || email} · ${label} · ${money(paid)}`;
  try {
    await db.from("submissions").insert({ kind: "booking", name, email, phone: String(m.phone || ""), subject, summary: `${label} · balance ${money(paid)} paid`, fields, status: "booked", source_path: "/booked", utm: { stripe_session: session.id } });
  } catch {}
  if (resendConfigured) {
    try { await sendEmail({ to: LEAD_ALERT_TO, ...leadAlertEmail({ kind: "booking", name, email, phone: String(m.phone || ""), subject: `💸 ${subject}`, summary: `${label} · balance ${money(paid)} paid`, fields }) }); } catch {}
  }
  return { ok: true, balance: true, matched };
}


// A monthly content payment (Studio → client → Months → pay link): mark the
// month paid. Nothing else to create — the month row already exists.
async function recordMonth(db, session) {
  const id = String(session.metadata?.month_id || "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false, reason: "no month id" };
  const { error } = await db.from("content_months").update({ paid_cents: Number(session.amount_total || 0), paid_at: new Date().toISOString(), stripe_session_id: session.id, updated_at: new Date().toISOString() }).eq("id", id);
  return error ? { ok: false, reason: error.message } : { ok: true, month: id };
}

// An agreement / custom invoice paid from /sign/<token> (lib/agreements.js).
async function recordAgreement(db, session) {
  const id = String(session.metadata?.agreement || "");
  if (!id) return { ok: false, reason: "no agreement id" };
  const { data: row } = await db.from("agreements").select("id, status, kind, client_name, client_email, client_phone, business, note, amount_cents, signed_name").eq("id", id).maybeSingle();
  if (!row) return { ok: false, reason: "unknown agreement" };
  if (row.status === "paid") return { ok: true, id, duplicate: true };
  const ref = (x) => (typeof x === "string" ? x : x?.id || "");
  // Stripe's webhook and the client's own page can both get here at once: only
  // the one that flips it to paid goes on, so nothing is started twice.
  const { data: won, error } = await db.from("agreements").update({
    status: "paid",
    stripe_session_id: session.id,
    // A monthly plan has no single payment: its Stripe subscription id
    // (sub_…) goes here instead, so Command Center can show its live state.
    payment_intent: row.kind === "plan" ? ref(session.subscription) : ref(session.payment_intent),
    paid_cents: Number(session.amount_total || 0),
    paid_at: new Date().toISOString(),
  }).eq("id", id).neq("status", "paid").select("id");
  if (error) return { ok: false, reason: error.message };
  if (!won?.length) return { ok: true, id, duplicate: true };
  try {
    const q = session.metadata?.quote ? await getQuote(db, session.metadata.quote) : await getQuoteByBill(db, id);
    if (q) await quotePaid(db, q, { paid: Number(session.amount_total || 0) / 100, session: session.id, upkeep: await startUpkeep(db, q, session) });
  } catch {}
  if (row.kind === "plan") { try { await planStarted(db, session, row); } catch {} }
  return { ok: true, id };
}

// A website in a proposal: its monthly upkeep starts by itself on the card they
// just used (lib/agreements.js UPKEEP). q.upkeep is set when they sign, so only
// someone who signed the words about it is ever charged. It is kept as a
// started plan, so the client's "Your plan" card, Stop this plan and the
// morning email all work on it. → { on, note } or null
async function startUpkeep(db, q, session) {
  const dollars = Number(session.metadata?.upkeep || 0);
  if (!dollars || dollars !== Number(q.upkeep)) return null;
  const each = `${money(dollars)}/month`;
  let sub = "";
  try { sub = await startMonthlyPlan(session, dollars); }
  catch (e) { return { on: false, note: `NOT started (${e.message}). Set up ${each} in Stripe` }; }
  let saved = false;
  try {
    const { data: ag } = await db.from("agreements").select("agreement_text, text_version, signed_name, signed_at").eq("id", q.agreementId).maybeSingle();
    const { error } = await db.from("agreements").insert({
      token: crypto.randomBytes(9).toString("base64url"), kind: "plan", client_name: q.name, client_email: q.email, client_phone: q.phone || "", business: q.business || "",
      amount_cents: dollars * 100, note: `${UPKEEP_NOTE}, started with the build`, sign_required: true, status: "paid", payment_intent: sub, paid_cents: 0, paid_at: new Date().toISOString(),
      agreement_text: ag?.agreement_text || "", text_version: ag?.text_version || "", signed_name: ag?.signed_name || "", signed_at: ag?.signed_at || null,
    });
    saved = !error;
  } catch {}
  return { on: true, note: `${each}, first charge in ${UPKEEP_AFTER} days (${sub})${saved ? "" : ". It is running in Stripe but could not be saved in Studio"}` };
}

// A monthly plan signed and its first month paid (/sign/<token>, kind plan):
// roster, a Booked row in the Inbox, and an alert to Brandon. Stripe sends
// the client the receipt; nothing else goes to them from here.
async function planStarted(db, session, row) {
  const paid = Number(session.amount_total || 0) / 100;
  const email = String(row.client_email || "").toLowerCase();
  if (email) {
    try {
      const { data: c } = await db.from("clients").select("id").eq("email", email).maybeSingle();
      if (!c) await db.from("clients").insert({ email, name: row.client_name, phone: row.client_phone || "" });
    } catch {}
  }
  const each = money(Number(row.amount_cents || 0) / 100);
  const label = `${String(row.note || "Monthly plan").split(" — ")[0]}${row.business ? ` — ${row.business}` : ""}`;
  const fields = [
    ["what it's for", "Monthly plan (social media management)"],
    ["plan", row.note || ""],
    ["each month", `${each}, charged to their card automatically`],
    ["paid today", money(paid)],
    ["name", row.client_name], ["email", email], ["phone", row.client_phone || ""], ["business", row.business || ""],
    ["signed as", row.signed_name || ""],
  ].filter(([, v]) => String(v || "").trim());
  try {
    await db.from("submissions").insert({
      kind: "booking", name: row.client_name, email, phone: row.client_phone || "",
      subject: `Plan started — ${row.client_name} · ${label} · ${each}/mo`,
      summary: `Monthly plan · ${label} · ${each}/mo · first month paid`,
      fields, status: "booked", source_path: "/sign", utm: { stripe_session: session.id, agreement: row.id },
    });
  } catch {}
  if (resendConfigured) {
    try { await sendEmail({ to: LEAD_ALERT_TO, ...leadAlertEmail({ kind: "booking", name: row.client_name, email, phone: row.client_phone || "", subject: `💸 Plan started — ${row.client_name} · ${label} · ${each}/mo`, summary: `${label} · first month ${money(paid)} paid`, fields }) }); } catch {}
  }
}

// Brandon tapped Mark paid on a bill (a check, cash). If the bill came from a
// proposal, that proposal moves to step 4 too.
export async function billPaidByHand(db, billId, { paid, method }) {
  const q = await getQuoteByBill(db, billId);
  if (q) await quotePaid(db, q, { paid, method: method || "other" });
}

// A quote's bill is paid (lib/proposal.js step 4): mark the quote paid, add
// them to the roster, drop a Booked row in the Inbox, and alert Brandon when
// it came by card. Nothing goes to the client: Stripe sends the receipt.
async function quotePaid(db, q, { paid, session = "", method = "", upkeep = null }) {
  if (q.status === "paid") return;
  await patchQuote(db, q.id, { status: "paid", paid, paidAt: new Date().toISOString(), stripeSession: session, paidBy: method, ...(upkeep?.on ? { upkeepOn: true } : {}) });
  if (q.email) {
    try {
      const { data: c } = await db.from("clients").select("id").eq("email", q.email).maybeSingle();
      if (!c) await db.from("clients").insert({ email: q.email, name: q.name, phone: q.phone || "" });
    } catch {}
  }
  const opt = (q.options || [])[q.picked] || null;
  const label = `${opt ? packageName(opt) : "Proposal"}${q.business ? ` — ${q.business}` : ""}`;
  const fields = [
    ["what it's for", "Quote (business or event)"],
    ["picked", opt ? packageName(opt) : ""],
    ["paid in full", `${money(paid)}${method ? ` by ${method === "other" ? "hand" : method}` : ""}`],
    ["what they get", opt ? opt.lines.map((l) => `${l.qty} × ${l.name}`).join(" · ") : ""],
    ["when", q.when || ""],
    ["name", q.name], ["email", q.email], ["phone", q.phone || ""], ["business", q.business || ""],
    ["website upkeep", upkeep?.note || (q.upkeep && method ? `They paid by hand, so there is no card on file. Send the ${money(q.upkeep)} link each month from Payments, Website upkeep` : "")],
    ["signed as", q.signedName || ""],
  ].filter(([, v]) => String(v || "").trim());
  try {
    await db.from("submissions").insert({
      kind: "booking", name: q.name, email: q.email, phone: q.phone || "",
      subject: `Booked — ${q.name} · ${label} · ${money(paid)} paid`,
      summary: `Quote · ${label} · ${money(paid)} paid`,
      fields, status: "booked", source_path: "/q", utm: { ...(session ? { stripe_session: session } : {}), quote: q.id },
    });
  } catch {}
  if (resendConfigured && !method) {
    try { await sendEmail({ to: LEAD_ALERT_TO, ...leadAlertEmail({ kind: "booking", name: q.name, email: q.email, phone: q.phone || "", subject: `💸 Quote paid — ${q.name} · ${label} · ${money(paid)}`, summary: `${label} · ${money(paid)} paid`, fields }) }); } catch {}
  }
}
