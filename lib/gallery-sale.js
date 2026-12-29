// A price on ONE gallery (2026-12-28, Christian's fight clips). Brandon sets
// what it is and what it costs on the gallery's Details tab. That makes a plain
// invoice, and the gallery stays look-only until THAT invoice is paid. No email
// is needed: the client pays from the gallery and Stripe asks for their email.
//
// The gallery keeps the invoice's id in design.sale = { bill: "<agreements.id>" }.
// Paid is paid for good: a later bill never locks these files again.

import crypto from "node:crypto";
import { TEXT_VERSION, billLines, billNote, money } from "./agreements";
import { resolveDesign } from "./design";
import { clip } from "./visitor";

export const SALE_COLS = "id, token, status, amount_cents, paid_cents, note, period";
const OPEN = ["sent", "signed"];

export class SaleError extends Error {}

// The gallery an invoice opens, or null. For the /sign page.
export async function galleryForBill(db, billId) {
  try {
    const { data } = await db.from("galleries").select("id, title, share_token").contains("design", { sale: { bill: String(billId) } }).limit(1).maybeSingle();
    return data || null;
  } catch {
    return null;
  }
}

// What the Studio box shows. state: none | open | paid | missing (the invoice
// was cancelled, so the gallery is locked with nothing to pay).
export async function readSale(db, gallery) {
  const bill = resolveDesign(gallery.design).sale?.bill;
  if (!bill) return { state: "none" };
  const { data: row, error } = await db.from("agreements").select(SALE_COLS).eq("id", bill).maybeSingle();
  if (error) throw new SaleError("Couldn't check the price. Reload and try again.");
  if (!row || row.status === "void") return { state: "missing" };
  const { rows, included } = billLines(row);
  const items = rows.length ? [...rows.map((r) => ({ what: r.name, amount: r.cents / 100 })), ...included.map((what) => ({ what, amount: 0 }))] : [{ what: row.period || "", amount: row.amount_cents / 100 }];
  return { state: row.status === "paid" ? "paid" : "open", amount: money(row.status === "paid" ? row.paid_cents || row.amount_cents : row.amount_cents), items, path: `/sign/${row.token}` };
}

// A 0 price is a free extra: the invoice lists it as included.
function cleanItems(raw) {
  const items = (Array.isArray(raw) ? raw : []).slice(0, 10)
    .map((i) => ({ name: clip(String(i?.what || "").replace(/[()]/g, "").trim(), 80), cents: Math.round(Number(i?.amount) * 100) }))
    .filter((i) => i.name || i.cents);
  if (!items.length) throw new SaleError("Type what it is and the price");
  for (const i of items) {
    if (!i.name) throw new SaleError("Type what each price is for");
    if (!(i.cents >= 0)) throw new SaleError(`That price for ${i.name} doesn't look right`);
  }
  const cents = items.reduce((n, i) => n + i.cents, 0);
  if (cents < 100) throw new SaleError("The total has to be at least $1");
  if (cents > 2000000) throw new SaleError("The total can't be over $20,000");
  return { items, cents };
}

// Set or change the price. An unpaid invoice is edited in place, so a link
// already sent keeps working.
export async function setSale(db, gallery, raw) {
  const { items, cents } = cleanItems(raw);
  const design = resolveDesign(gallery.design);
  const words = { amount_cents: cents, period: clip(items.filter((i) => i.cents).map((i) => i.name).join(", "), 60), note: billNote(items) };
  if (design.sale?.bill) {
    const now = await readSale(db, gallery);
    if (now.state === "paid") throw new SaleError("This one is already paid. Its price can't change.");
    if (now.state === "open") {
      const { data, error } = await db.from("agreements").update(words).eq("id", design.sale.bill).in("status", OPEN).select("id");
      if (error || !data?.length) throw new SaleError("Couldn't change the price. Reload and try again.");
      return gallery.design;
    }
  }
  if (!gallery.client_id) throw new SaleError("Put this gallery under a client first");
  const { data: c } = await db.from("clients").select("name, email, phone").eq("id", gallery.client_id).maybeSingle();
  if (!c?.email) throw new SaleError("Put this gallery under a client first");
  const { data: bill, error } = await db.from("agreements").insert({
    token: crypto.randomBytes(9).toString("base64url"), kind: "invoice", client_name: c.name || "Client", client_email: c.email.toLowerCase(), client_phone: c.phone || "",
    business: "", site_url: "", ...words, sign_required: false, agreement_text: "", text_version: TEXT_VERSION, status: "sent",
  }).select("id").single();
  if (error) throw new SaleError("Couldn't make the invoice. Try again.");
  const next = resolveDesign({ ...design, sale: { bill: bill.id } });
  const { error: saveError } = await db.from("galleries").update({ design: next }).eq("id", gallery.id);
  if (saveError) {
    await db.from("agreements").update({ status: "void" }).eq("id", bill.id);
    throw new SaleError("Couldn't save the price. Try again.");
  }
  return next;
}

// Take the price off: the invoice is cancelled and the gallery opens.
export async function clearSale(db, gallery) {
  const design = resolveDesign(gallery.design);
  if (!design.sale?.bill) return gallery.design;
  const { error: voidError } = await db.from("agreements").update({ status: "void" }).eq("id", design.sale.bill).in("status", OPEN);
  if (voidError) throw new SaleError("Couldn't cancel the invoice. Try again.");
  const now = await readSale(db, gallery);
  if (now.state === "paid") throw new SaleError("This one is already paid, so the gallery is already open.");
  const next = resolveDesign({ ...design, sale: null });
  const { error } = await db.from("galleries").update({ design: next }).eq("id", gallery.id);
  if (error) throw new SaleError("Couldn't take the price off. Try again.");
  return next;
}
