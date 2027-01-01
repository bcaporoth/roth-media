import { NextResponse } from "next/server";
import { setPlanStop } from "../../../../lib/plan-status";
import crypto from "node:crypto";
import { isAdminRequest } from "../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { AGREEMENT_KINDS, BILL_NOTE_MAX, RETIRED_KINDS, TEXT_VERSION, agreementText, sendCopy, shootNote, shootOf, signOnly, withShoot } from "../../../../lib/agreements";
import { splitBill } from "../../../../lib/bill-split";
import { billPaidByHand } from "../../../../lib/booking";
import { galleryForBill } from "../../../../lib/gallery-sale";
import { planById } from "../../../../lib/plans";
import { isDay } from "../../../../lib/proposal-ready";
import { getQuoteByBill } from "../../../../lib/quotes-server";
import { clip } from "../../../../lib/visitor";
import { PAY_METHODS, missingPaidCols, paidLine, receivedAt } from "../../../../lib/paid-by-hand";

export const dynamic = "force-dynamic";
const bad = (msg, status = 422) => NextResponse.json({ error: msg }, { status });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Studio → Payments → Send an agreement. Makes the private /sign link.
// Nothing here messages the client: Email it (api/admin/paper) or his own text does.
export async function POST(request) {
  if (!(await isAdminRequest())) return bad("Not authorized", 401);
  const b = await request.json().catch(() => ({}));
  if (b.void && b.id) {
    const { error } = await supabaseAdmin().from("agreements").update({ status: "void" }).eq("id", b.id).neq("status", "paid").or("kind.not.in.(general,job),status.neq.signed"); // what they signed stays
    return error ? bad("Couldn't void that", 500) : NextResponse.json({ ok: true });
  }
  // Stop a monthly plan at the end of the month already paid for, or undo that
  // before the day comes (lib/plan-status.js). Never a refund, never instant.
  if (b.planStop !== undefined && b.id) {
    try { return NextResponse.json({ ok: true, plan: await setPlanStop(supabaseAdmin(), b.id, Boolean(b.planStop)) }); }
    catch (e) { return bad(e?.message || "Couldn't change that plan", 422); }
  }
  // Paid outside Studio (cash, Venmo, a check). 2026-12-11, Brandon: "the ability to either mark them
  // done, or archive them, or delete them." Not for monthly plans: Stripe keeps those.
  if (b.markPaid && b.id) {
    const db = supabaseAdmin();
    const { data: row } = await db.from("agreements").select("id, kind, status, amount_cents").eq("id", b.id).maybeSingle();
    if (!row) return bad("That bill isn't here any more", 404);
    if (row.kind === "plan") return bad("A monthly plan is paid through Stripe");
    if (signOnly(row.kind)) return bad("There is nothing to pay on this one. Mark its bill paid instead.");
    if (row.status === "paid" || row.status === "void") return bad("That one is already closed");
    // How they paid, the check number and the day it came in (2026-12-21, Croft paying by check).
    const method = PAY_METHODS[b.method] ? b.method : "";
    const ref = clip(String(b.ref || "").trim(), 40);
    const at = receivedAt(String(b.date || ""));
    if (!at) return bad("Pick the day the payment came in (today or earlier)");
    const base = { status: "paid", paid_cents: row.amount_cents, paid_at: at };
    let { error } = await db.from("agreements").update({ ...base, paid_method: method, paid_ref: ref }).eq("id", b.id);
    let detailsSaved = !error;
    if (missingPaidCols(error)) { ({ error } = await db.from("agreements").update(base).eq("id", b.id)); detailsSaved = false; } // supabase/paid-by-hand.sql not run yet
    if (error) return bad("Couldn't mark that paid", 500);
    try { await billPaidByHand(db, row.id, { paid: row.amount_cents / 100, method }); } catch {} // from a proposal → its step 4
    return NextResponse.json({ ok: true, detailsSaved, line: paidLine(detailsSaved ? { ...base, paid_method: method, paid_ref: ref } : base) });
  }
  // The shoot date on a bill that is already out, paid or not. No price changes.
  if (b.setShoot && b.id) {
    const db = supabaseAdmin();
    const { data: row } = await db.from("agreements").select("id, kind, status, amount_cents, period, note").eq("id", b.id).maybeSingle();
    if (!row || row.status === "void") return bad("That bill isn't here any more", 404);
    if (!shootOf(row)) return bad("This bill has no single shoot date to change");
    if (b.day && !isDay(b.day)) return bad("That date doesn't look right");
    const { data: done, error } = await db.from("agreements").update({ note: withShoot(row.note, shootNote(b.day || "", clip(b.time, 60))) }).eq("id", row.id).eq("note", row.note).select("id");
    if (error || !done?.length) return bad("Couldn't save that date. Reload the page and try again.", 500);
    return NextResponse.json({ ok: true });
  }
  // Split an unpaid bill in two, so they can pay for one thing by itself.
  // split: which items (by position) move to the new bill; was: the note he was looking at.
  if (b.split && b.id) {
    const db = supabaseAdmin();
    const { data: row } = await db.from("agreements").select("*").eq("id", b.id).maybeSingle();
    if (!row || row.status === "void") return bad("That bill isn't here any more", 404);
    if (row.kind !== "invoice") return bad("Only an invoice can be split");
    if (row.status === "paid") return bad("This one is already paid, so it can't be split");
    const q = await getQuoteByBill(db, row.id);
    if (q && !["void", "deleted"].includes(q.status)) return bad("This one came from a proposal they signed for the full price, so it can't be split");
    if (await galleryForBill(db, row.id)) return bad("Paying this one unlocks a gallery, so it can't be split");
    const changed = () => bad("This invoice changed since you opened it. Reload the page and try again.", 409);
    if (String(b.was ?? "") !== row.note) return changed();
    const two = splitBill(row, b.split);
    if (two.error) return bad(two.error);
    // The new one first: if the second step fails it is taken back, and nothing is ever missing from what they owe.
    const copy = Object.fromEntries(["kind", "client_name", "client_email", "client_phone", "business", "site_url", "sign_required", "text_version", "day_id"].filter((c) => row[c] !== undefined).map((c) => [c, row[c]]));
    const { data: made, error } = await db.from("agreements").insert({ ...copy, ...two.moved, token: crypto.randomBytes(9).toString("base64url"), status: "sent", created_at: new Date(new Date(row.created_at).getTime() - 1000).toISOString() }).select("id").single(); // same invoice date, listed right under the one it came from
    if (error) return bad("Couldn't split that. Try again.", 500);
    const { data: done, error: e2 } = await db.from("agreements").update(two.keep).eq("id", row.id).eq("status", row.status).eq("amount_cents", row.amount_cents).eq("note", row.note).select("id");
    if (e2 || !done?.length) {
      await db.from("agreements").update({ status: "void" }).eq("id", made.id);
      return e2 ? bad("Couldn't split that. Try again.", 500) : changed();
    }
    return NextResponse.json({ ok: true, id: made.id });
  }
  if (RETIRED_KINDS.includes(b.kind)) return bad("That agreement is retired. Send a proposal instead: they sign the Project Agreement inside it.");
  const kind = AGREEMENT_KINDS[b.kind] && b.kind !== "job" ? b.kind : "upkeep";
  // A monthly plan: the tier, its fee and an optional ads fee (dollars a
  // month). The total is what Stripe charges every month.
  const tier = kind === "plan" ? planById(String(b.plan || "")) : null;
  const price = Math.round(Number(b.amount) || 0), ads = kind === "plan" && b.adsOn ? Math.round(Number(b.ads) || 0) : 0;
  if (kind === "plan") {
    if (!tier) return bad("Pick Tier 1, 2 or 3");
    if (!(price >= 50)) return bad("Type the plan's price a month");
    if (b.adsOn && !(ads >= 1)) return bad("Type the ads fee a month, or untick ads");
  }
  const amount_cents = kind === "plan" ? (price + ads) * 100 : Math.round(Number(b.amount) * 100);
  const client_name = clip(b.name, 120), client_email = clip(b.email, 160).toLowerCase(), client_phone = clip(b.phone, 40);
  if (!client_name) return bad("Add the client's name");
  if (!EMAIL_RE.test(client_email)) return bad("That email doesn't look right");
  if (!(amount_cents >= 100 && amount_cents <= 2000000)) return bad("Enter an amount between $1 and $20,000");
  const row = {
    token: crypto.randomBytes(9).toString("base64url"), kind, client_name, client_email, client_phone,
    business: clip(b.business, 160), site_url: clip(b.site, 200), amount_cents,
    period: clip(b.period, 60),
    note: tier ? `${tier.name} — ${tier.short}${ads ? ` · ads run for you ($${ads}/mo)` : ""}` : clip(b.note, kind === "invoice" ? BILL_NOTE_MAX : 600),
    sign_required: kind !== "invoice" && !b.invoiceOnly,
    // An edited agreement is frozen at creation; otherwise the template is
    // snapshotted when she signs (api/sign).
    agreement_text: kind !== "invoice" && !b.invoiceOnly ? clip(b.text, 20000) : "",
    text_version: TEXT_VERSION + (tier ? "-plan" : "") + (clip(b.text, 1) ? "-custom" : ""), status: "sent",
  };
  // A plan's text is always frozen now: the tier and the ads fee aren't
  // columns, so it can't be rebuilt from the row later.
  if (tier && !row.agreement_text) row.agreement_text = agreementText("plan", { client_name, business: row.business, plan: tier.id, price, ads, period: row.period });
  const { data, error } = await supabaseAdmin().from("agreements").insert(row).select("*").single();
  if (error) return bad(/relation .*agreements/i.test(error.message) ? "Run supabase/agreements.sql once in Supabase first." : error.message, 500);
  const origin = new URL(request.url).origin;
  const site = /(^|\.)rothmediaco\.com$/.test(new URL(origin).hostname) || /localhost/.test(origin) ? origin : "https://rothmediaco.com";
  const url = `${site}/sign/${data.token}`;
  return NextResponse.json({ ok: true, id: data.id, url, copy: sendCopy(data, url) });
}
