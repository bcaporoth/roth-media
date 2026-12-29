import { NextResponse } from "next/server";
import { stripe, stripeConfigured } from "../../../lib/stripe";
import { adminConfigured, supabaseAdmin } from "../../../lib/supabase-admin";
import { AGREEMENT_KINDS, OFFER_DAYS, agreementText, billLines, billNote, money, offerExpired, signOnly } from "../../../lib/agreements";
import { realEmail } from "../../../lib/no-email";
import { clip } from "../../../lib/visitor";

export const dynamic = "force-dynamic";
const bad = (msg, status = 422) => NextResponse.json({ error: msg }, { status });

// /sign/<token>: save the typed signature on the row (with the exact text
// they read), then open Stripe Checkout for this month's amount.
export async function POST(request) {
  if (!adminConfigured) return bad("Signing isn't switched on yet — text Brandon at 845-549-4425.", 503);
  const b = await request.json().catch(() => ({}));
  if (b.website) return bad("Bad request");
  const token = clip(b.token, 40);
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(token)) return bad("That link isn't right");
  const db = supabaseAdmin();
  const { data: row } = await db.from("agreements").select("*").eq("token", token).maybeSingle();
  if (!row || row.status === "void") return bad("That link has expired — text Brandon for a new one.", 404);
  if (row.status === "paid") return bad("This one's already paid — thank you!", 409);
  if (offerExpired(row)) return bad(`This proposal was good for ${OFFER_DAYS} days and has expired — text Brandon at 845-549-4425 for a fresh one.`, 410);

  if (signOnly(row.kind) && row.status === "signed") return bad("You've already signed this one. Thank you!", 409);
  let patch = {};
  if (row.sign_required && row.status !== "signed") {
    const signature = clip(b.signature, 120);
    if (!b.agree || signature.length < 2) return bad("Type your name to sign, and check the box");
    patch = {
      status: "signed", signed_name: signature, signed_at: new Date().toISOString(),
      signed_ip: (request.headers.get("x-forwarded-for") || "").split(",")[0].trim(),
      signed_ua: clip(request.headers.get("user-agent"), 200),
      agreement_text: row.agreement_text || agreementText(row.kind, row),
    };
    const { error } = await db.from("agreements").update(patch).eq("id", row.id);
    if (error) return bad("Couldn't save your signature — try again or text Brandon.", 500);
  }
  // The working agreement has nothing to pay: signing is the whole thing.
  if (row.kind === "general") return NextResponse.json({ signed: true, url: "" });
  if (!stripeConfigured) return NextResponse.json({ signed: true, url: "" });

  const origin = new URL(request.url).origin;
  const site = /(^|\.)rothmediaco\.com$/.test(new URL(origin).hostname) || /localhost/.test(origin) ? origin : "https://rothmediaco.com";
  const k = AGREEMENT_KINDS[row.kind] || AGREEMENT_KINDS.upkeep;
  const name = row.kind === "shoot" ? `Content Day — ${row.business || row.client_name}${row.period ? ` · ${row.period}` : ""}` : row.kind === "invoice" ? `Invoice${row.period ? ` — ${row.period}` : ""}` : `Website upkeep${row.period ? ` — ${row.period}` : ""}`;
  const { rows } = billLines(row);
  const description = clip((row.kind === "invoice" && rows.length ? billNote(rows.map(({ name: n, cents }) => ({ name: n, cents }))) : row.note) || (row.kind === "invoice" ? "" : row.kind === "shoot" ? `One Content Day shoot at ${row.business || "your business"} — licensed for your business, forever.` : `One round of updates this month for ${row.business || row.client_name}.`), 300) || undefined;
  const email = realEmail(row.client_email);
  const metadata = { kind: "agreement", agreement: String(row.id), token, agreement_kind: row.kind, name: row.client_name, business: row.business, phone: row.client_phone };
  // A monthly plan: a Stripe subscription. The first month is charged now,
  // then the same card every month on the same date, with no link from
  // Brandon. lib/booking.js marks it paid and saves the subscription id.
  if (row.kind === "plan") {
    const amt = money(row.amount_cents);
    try {
      const session = await stripe("POST", "/checkout/sessions", {
        mode: "subscription",
        line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: row.amount_cents, recurring: { interval: "month" }, product_data: { name: `Monthly plan — ${row.business || row.client_name}`, ...(row.note ? { description: clip(row.note, 300) } : {}) } } }],
        ...(email ? { customer_email: email } : {}), // none on file: Stripe asks for it
        metadata,
        subscription_data: { description: `${k.title} — ${row.business || row.client_name}`, metadata },
        success_url: `${site}/sign/${token}?s={CHECKOUT_SESSION_ID}`,
        cancel_url: `${site}/sign/${token}`,
        custom_text: { submit: { message: `That's ${amt} today for your first month. After that, ${amt} is charged to this card automatically each month. Stop any time. Update your card at rothmediaco.com/billing.` } },
      });
      return NextResponse.json({ signed: true, url: session.url });
    } catch (err) {
      return bad(err.message, 502);
    }
  }
  try {
    const session = await stripe("POST", "/checkout/sessions", {
      mode: "payment",
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: row.amount_cents, product_data: { name, ...(description ? { description } : {}) } } }],
      ...(email ? { customer_email: email } : {}), // none on file: Stripe asks for it
      metadata,
      payment_intent_data: { description: `${k.title} — ${row.business || row.client_name}`, metadata },
      success_url: `${site}/sign/${token}?s={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/sign/${token}`,
      custom_text: { submit: { message: row.kind === "shoot" ? `That's ${money(row.amount_cents)} for your Content Day — the date's locked. Receipt by email; I'll text you before the shoot to confirm the plan.` : row.kind === "invoice" ? "Thank you! A receipt lands in your email." : `That's ${money(row.amount_cents)} for this month's website upkeep. Receipt by email; next month I'll send a fresh link.` } },
    });
    return NextResponse.json({ signed: true, url: session.url });
  } catch (err) {
    return bad(err.message, 502);
  }
}
