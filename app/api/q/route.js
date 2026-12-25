import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { stripe, stripeConfigured } from "../../../lib/stripe";
import { adminConfigured, supabaseAdmin } from "../../../lib/supabase-admin";
import { BILL_NOTE_MAX, SHOOT_TBD, TEXT_VERSION, UPKEEP, UPKEEP_AFTER, agreementText, billNote, shootWords, upkeepNote } from "../../../lib/agreements";
import { claimQuote, getQuoteByToken, patchQuote } from "../../../lib/quotes-server";
import { billLine, lineFull, lineInfo, lineLabel, money, needsShoot, optionTotals, packageName, quoteTotals, quoteExpired, siteKind, QUOTE_DAYS } from "../../../lib/quotes";
import { eventProblem, isDay, readyWhen, todayNY, withJobNotes } from "../../../lib/proposal-ready";
import { billIdOf } from "../../../lib/proposal";
import { clip } from "../../../lib/visitor";
import { resendConfigured, sendEmail } from "../../../lib/resend";
import { LEAD_ALERT_TO, leadAlertEmail } from "../../../lib/studio-emails";

export const dynamic = "force-dynamic";
const bad = (msg, status = 422) => NextResponse.json({ error: msg }, { status });
const newToken = () => crypto.randomBytes(9).toString("base64url");

// /q/<token>, steps 2 and 3 (lib/proposal.js). The price comes from the
// stored quote, never the browser.
//   sign  → saves the signed agreement (kind "job", no money on it) and makes
//           the bill (kind "invoice") from the option they picked
//   card  → Stripe Checkout for that bill; lib/booking.js marks it paid
//   check → the bill stays open, marked "waiting on their check"; Brandon
//           taps Mark paid when it arrives
export async function POST(request) {
  if (!adminConfigured) return bad("Proposals aren't switched on yet. Text Brandon at 845-549-4425.", 503);
  const b = await request.json().catch(() => ({}));
  if (b.website) return bad("Bad request");
  const db = supabaseAdmin();
  const q = await getQuoteByToken(db, clip(b.token, 40));
  if (!q || q.status === "void" || q.status === "deleted") return bad("That link has expired. Text Brandon for a new one.", 404);
  if (q.status === "paid") return bad("This one's already paid. Thank you!", 409);
  if (b.action === "sign") return sign(request, db, q, b);
  if (b.action === "card" || b.action === "check") return pay(request, db, q, b.action);
  return bad("Bad request", 400);
}

async function sign(request, db, q, b) {
  if (q.status === "signed") return bad("You already signed this one. Refresh the page to pay.", 409);
  if (quoteExpired(q)) return bad(`This proposal was good for ${QUOTE_DAYS} days and has expired. Text Brandon at 845-549-4425 for a fresh one.`, 410);
  const idx = Number(b.option);
  const option = Number.isInteger(idx) ? (q.options || [])[idx] : null;
  if (!option) return bad("Pick one of the options first");
  const signature = clip(b.signature, 120);
  if (!b.agree || signature.length < 2) return bad("Type your name to sign, and check the box");

  const { total } = quoteTotals(option, { rate: q.rate });
  // Brandon changed the proposal while they had it open: they must sign the
  // price they can see.
  if (Number(b.total) !== total) return bad("This proposal was just updated. Refresh the page to see the new one.", 409);
  // A ready-made proposal: the event date is Brandon's if he set one, else
  // theirs, and the two-together price needs it far enough out.
  const theirs = option.ready && !q.eventDate && isDay(b.eventDate) ? b.eventDate : "";
  const eventDate = q.eventDate || theirs;
  if (option.ready) {
    const problem = eventProblem(option.ready, eventDate);
    if (problem) return bad(problem);
  }
  const when = option.ready ? readyWhen(option.ready, { day: q.dayDate, event: eventDate }) : q.when || "";
  const now = new Date().toISOString();

  // Only one signature can win, even on a double tap.
  const agreementToken = newToken();
  if (!(await claimQuote(db, q, { status: "signed", picked: idx, total, credit: null, agreementToken, signedName: signature, signedAt: now, when, upkeep: siteKind(option) ? UPKEEP : 0, ...(theirs ? { theirDate: theirs } : {}) }))) return bad("This proposal just changed. Refresh the page.", 409);
  const undo = async () => { try { await patchQuote(db, q.id, { status: "sent", picked: null, agreementToken: "", signedName: "", signedAt: "", upkeep: 0, when: q.when || "", theirDate: "" }); } catch {} };

  const who = { client_name: q.name, client_email: q.email, client_phone: q.phone || "", business: q.business || "", site_url: "" };
  const { data: ag, error } = await db.from("agreements").insert({
    ...who, token: agreementToken, kind: "job", amount_cents: 0, period: clip(when, 120),
    note: clip(option.lines.map(lineLabel).join(" · "), 600),
    sign_required: true, status: "signed", signed_name: signature, signed_at: now,
    signed_ip: (request.headers.get("x-forwarded-for") || "").split(",")[0].trim(),
    signed_ua: clip(request.headers.get("user-agent"), 200),
    agreement_text: withJobNotes(agreementText("shoot", { ...who, proposal: true, period: when, amount_cents: total * 100, lines: option.lines.map(lineFull), site: siteKind(option) }), q.jobNotes),
    text_version: `${TEXT_VERSION}-proposal`,
  }).select("id").single();
  if (error) { await undo(); return bad("Couldn't save your signature. Try again or text Brandon.", 500); }

  const { data: bill, error: billError } = await db.from("agreements").insert({
    ...who, token: newToken(), kind: "invoice", amount_cents: total * 100,
    // A bill's "what it's for": a short name, then every line with its price.
    // Due the day they sign (Brandon, 2026-12-22).
    period: option.ready ? `${option.label}${option.lines.length > 1 ? " + extras" : ""}` : clip(option.lines.map((l) => lineInfo(l).title).join(" + "), 60),
    note: clip(billNote(option.lines.map((l) => ({ ...billLine(l), cents: optionTotals({ lines: [l] }, q.rate).total * 100 })), {
      notes: [when ? shootWords(when) : needsShoot(option.lines) && SHOOT_TBD, siteKind(option) && upkeepNote], due: todayNY(),
    }), BILL_NOTE_MAX),
    sign_required: false, status: "sent", agreement_text: "", text_version: TEXT_VERSION,
  }).select("id").single();
  if (billError) {
    try { await db.from("agreements").update({ status: "void" }).eq("id", ag.id); } catch {}
    await undo();
    return bad("Couldn't make your bill. Try again or text Brandon.", 500);
  }
  await patchQuote(db, q.id, { agreementId: ag.id, billId: bill.id });
  return NextResponse.json({ signed: true });
}

async function pay(request, db, q, how) {
  if (q.status !== "signed") return bad("Sign the agreement first", 409);
  const { data: bill } = await db.from("agreements").select("id, token, status, amount_cents").eq("id", billIdOf(q)).maybeSingle();
  if (!bill || bill.status === "void") return bad("That bill was taken back. Text Brandon at 845-549-4425.", 404);
  if (bill.status === "paid") return bad("This one's already paid. Thank you!", 409);
  const option = (q.options || [])[q.picked] || { label: "", lines: [] };
  const amt = money(bill.amount_cents / 100);
  const who = q.business || q.name;

  if (how === "check") {
    if (q.payBy !== "check") {
      await patchQuote(db, q.id, { payBy: "check", checkAt: new Date().toISOString() });
      if (resendConfigured) {
        const fields = [["what it's for", option.lines.map((l) => lineInfo(l).title).join(" + ")], ["amount", amt], ["when", q.when || ""], ["name", q.name], ["email", q.email], ["phone", q.phone || ""], ["business", q.business || ""]].filter(([, v]) => v);
        try { await sendEmail({ to: LEAD_ALERT_TO, ...leadAlertEmail({ kind: "booking", name: q.name, email: q.email, phone: q.phone || "", subject: `Signed, paying by check: ${who} · ${amt}`, summary: `${who} signed and is sending a check for ${amt}. Tap Mark paid when it arrives.`, fields }) }); } catch {}
      }
    }
    return NextResponse.json({ ok: true });
  }

  if (!stripeConfigured) return bad("Card payment isn't switched on yet. Text Brandon at 845-549-4425.", 503);
  const origin = new URL(request.url).origin;
  const site = /(^|\.)rothmediaco\.com$/.test(new URL(origin).hostname) || /localhost/.test(origin) ? origin : "https://rothmediaco.com";
  const metadata = { kind: "agreement", agreement: String(bill.id), token: bill.token, agreement_kind: "invoice", quote: String(q.id), option: packageName(option), name: q.name, business: q.business || "", phone: q.phone || "", ...(q.upkeep ? { upkeep: String(q.upkeep) } : {}) };
  try {
    const session = await stripe("POST", "/checkout/sessions", {
      mode: "payment",
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: bill.amount_cents, product_data: { name: `${packageName(option)} — ${who}${q.when ? ` · ${q.when}` : ""}`, description: clip(option.lines.map(lineLabel).join(" · "), 300) || undefined } } }],
      customer_email: q.email,
      metadata,
      // A website: keep the card, so its upkeep starts by itself (lib/booking.js).
      ...(q.upkeep ? { customer_creation: "always", payment_method_types: ["card"] } : {}),
      payment_intent_data: { description: `Proposal: ${packageName(option)} — ${who}`, metadata, ...(q.upkeep ? { setup_future_usage: "off_session" } : {}) },
      success_url: `${site}/q/${q.token}?s={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/q/${q.token}`,
      custom_text: { submit: { message: `That's ${amt}, paid in full. ${q.upkeep ? `Website upkeep, $${q.upkeep} a month, starts in ${UPKEEP_AFTER} days on this card. Stop any time at rothmediaco.com/billing. ` : ""}Receipt by email; Brandon will be in touch to ${siteKind(option) === "only" ? "get your website started" : "plan the shoot"}.` } },
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    return bad(err.message, 502);
  }
}
