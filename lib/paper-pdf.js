// Invoices and agreements as a letter-size PDF (2026-12-23, Brandon: Warren
// has to "be able to print an invoice out… downloadable from there and sent
// to his email"). One file does all three: /sign/<token>/pdf opens it to
// print, ?download=1 saves it, and lib/paper-email.js attaches it.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { AGREEMENT_KINDS, BRAND, COMPANY, agreementText, money } from "./agreements";
import { paidHow } from "./paid-by-hand";
import { EMAIL } from "./site";

const PHONE = "845-549-4425";
const W = 612, H = 792, M = 56; // letter, in points
const INK = rgb(0.1, 0.09, 0.07), SOFT = rgb(0.4, 0.37, 0.33), LINE = rgb(0.82, 0.79, 0.74), CLAY = rgb(0.64, 0.29, 0.15);
const day = (t) => new Date(t).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });

// A bill (or a month's payment on an agreement already signed) prints as an
// invoice. Anything that gets signed prints as the agreement.
export const isInvoice = (row) => row.kind === "invoice" || !row.sign_required;

// Short enough to write on a check: the day it was made plus four characters.
export function invoiceNumber(row) {
  const ymd = new Date(row.created_at).toLocaleDateString("en-CA", { timeZone: "America/New_York" }).replace(/-/g, "");
  return `RM-${ymd}-${String(row.id).replace(/-/g, "").slice(0, 4).toUpperCase()}`;
}

export function paperName(row) {
  const who = String(row.business || row.client_name || "client").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "client";
  const what = isInvoice(row) ? `Invoice-${invoiceNumber(row)}` : (AGREEMENT_KINDS[row.kind]?.title || "Agreement").replace(/\s+/g, "-");
  return `Roth-Media-${what}-${who}.pdf`;
}

// What the bill is for: a heading, and the details under it when they say more.
function billLines(row) {
  const period = String(row.period || "").trim(), note = String(row.note || "").trim();
  if (!note) return { title: period || "Photo and video work", items: [] };
  // Quick bill cuts a long description to 60 characters for `period`; the note has it all.
  if (!period || note.startsWith(period)) return { title: note, items: [] };
  return { title: period, items: note.split(" · ").map((s) => s.trim()).filter((s) => s && s !== period) };
}

async function sheet(row, title) {
  const doc = await PDFDocument.create();
  // Fixed dates: the same paper always makes the same file.
  const made = new Date(row.paid_at || row.signed_at || row.created_at);
  doc.setTitle(title); doc.setAuthor(BRAND); doc.setCreationDate(made); doc.setModificationDate(made);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const known = new Set(font.getCharacterSet());
  // The built-in fonts have no emoji or arrows; drop what they can't draw.
  const clean = (s) => [...String(s ?? "").replace(/→/g, "to").replace(/\s/g, " ")].filter((c) => known.has(c.codePointAt(0))).join("").replace(/ +/g, " ").trim();
  const s = { doc, font, bold, page: null, y: 0 };

  s.newPage = () => { s.page = doc.addPage([W, H]); s.y = H - M; };
  s.room = (h) => { if (s.y - h < M + 24) s.newPage(); };
  s.wrap = (text, size, width, f = font) => {
    const out = [];
    let line = "";
    for (let word of clean(text).split(" ")) {
      const fits = (t) => f.widthOfTextAtSize(t, size) <= width;
      if (line && !fits(`${line} ${word}`)) { out.push(line); line = ""; }
      while (!line && !fits(word)) { // one very long word, like a web address
        let n = word.length;
        while (n > 1 && !fits(word.slice(0, n))) n--;
        out.push(word.slice(0, n)); word = word.slice(n);
      }
      line = line ? `${line} ${word}` : word;
    }
    if (line) out.push(line);
    return out;
  };
  s.text = (text, { x = M, width = W - M - x, size = 10.5, f = font, color = INK, lead = 1.45, gap = 0 } = {}) => {
    for (const ln of s.wrap(text, size, width, f)) {
      s.room(size * lead);
      s.y -= size * lead;
      s.page.drawText(ln, { x, y: s.y, size, font: f, color });
    }
    s.y -= gap;
  };
  s.right = (text, y, size, f = font, color = INK) => { const t = clean(text); s.page.drawText(t, { x: W - M - f.widthOfTextAtSize(t, size), y, size, font: f, color }); };
  s.rule = (gap = 14) => { s.y -= gap; s.page.drawLine({ start: { x: M, y: s.y }, end: { x: W - M, y: s.y }, thickness: 0.8, color: LINE }); s.y -= gap; };

  s.newPage();
  const logo = await doc.embedPng(await readFile(path.join(process.cwd(), "public/brand/wordmark-on-light.png")));
  const box = logo.scaleToFit(170, 44);
  s.page.drawImage(logo, { x: M, y: s.y - box.height, width: box.width, height: box.height });
  s.head = box.height;
  return s;
}

async function finish(s, left) {
  const pages = s.doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(`${BRAND} · ${EMAIL} · ${PHONE}`, { x: M, y: M - 22, size: 8.5, font: s.font, color: SOFT });
    const t = `${left} · Page ${i + 1} of ${pages.length}`;
    p.drawText(t, { x: W - M - s.font.widthOfTextAtSize(t, 8.5), y: M - 22, size: 8.5, font: s.font, color: SOFT });
  });
  return Buffer.from(await s.doc.save());
}

async function invoicePdf(row, payUrl) {
  const no = invoiceNumber(row), paid = row.status === "paid";
  const s = await sheet(row, `Invoice ${no}`);
  s.right("INVOICE", s.y - 22, 22, s.bold);
  s.y -= Math.max(s.head, 24) + 34;

  // Who it is from and to on the left, the facts on the right.
  const top = s.y;
  const col = { width: 250 };
  s.text("From", { ...col, size: 9, color: SOFT });
  s.text(COMPANY, { ...col, f: s.bold });
  s.text(BRAND, col); s.text(EMAIL, col); s.text(PHONE, { ...col, gap: 14 });
  s.text("Bill to", { ...col, size: 9, color: SOFT });
  s.text(row.business || row.client_name, { ...col, f: s.bold });
  if (row.business) s.text(row.client_name, col);
  s.text(row.client_email, col);
  const left = s.y;
  s.y = top;
  for (const [k, v] of [["Invoice number", no], ["Date", day(row.created_at)], paid ? ["Paid", day(row.paid_at || row.created_at)] : ["Due", "On receipt"]]) {
    s.text(k, { x: 360, size: 9, color: SOFT });
    s.text(v, { x: 360, f: s.bold, gap: 8 });
  }
  s.y = Math.min(left, s.y) - 10;

  s.rule();
  const amount = money(paid ? row.paid_cents || row.amount_cents : row.amount_cents);
  s.text("What it's for", { size: 9, color: SOFT });
  s.right("Amount", s.y, 9, s.font, SOFT);
  s.y -= 6;
  const { title, items } = billLines(row);
  const lineTop = s.y - 11.5 * 1.45;
  s.right(money(row.amount_cents), lineTop, 11.5, s.bold);
  s.text(title, { width: 380, size: 11.5, f: s.bold });
  for (const it of items) s.text(it, { width: 380, color: SOFT });
  s.rule();
  s.room(40);
  s.y -= 20;
  s.page.drawText(paid ? "Paid in full" : "Total due", { x: M, y: s.y, size: 13, font: s.bold, color: INK });
  s.right(amount, s.y, 22, s.bold);
  s.y -= 34;

  if (paid) {
    const how = paidHow(row);
    s.text(`${amount} received ${day(row.paid_at || row.created_at)}${how ? ` (${how})` : ""}. Nothing is owed on this invoice. Thank you!`, { size: 11 });
  } else {
    s.room(130);
    s.text("How to pay", { size: 13, f: s.bold, gap: 6 });
    s.text("By check", { f: s.bold });
    s.text(`Make it out to ${COMPANY} and write ${no} on it. Hand it to Brandon, or text ${PHONE} for where to mail it.`, { gap: 8 });
    s.text("By card, Apple Pay or Google Pay", { f: s.bold });
    s.text(payUrl, { color: CLAY });
  }
  s.y -= 22;
  s.text(`Questions? Reach me at ${EMAIL} or text ${PHONE}. Brandon Roth`, { color: SOFT });
  return finish(s, no);
}

async function agreementPdf(row) {
  const title = AGREEMENT_KINDS[row.kind]?.title || "Agreement";
  const s = await sheet(row, title);
  s.y -= s.head + 20;
  s.text(title, { size: 20, f: s.bold, gap: 2 });
  s.text([row.business, row.client_name].filter(Boolean).join(" · "), { color: SOFT, gap: 8 });
  for (const raw of (row.agreement_text || agreementText(row.kind, row)).split("\n")) {
    const ln = raw.trim();
    if (!ln) { s.y -= 5; continue; }
    if (ln.startsWith("## ")) { s.room(60); s.y -= 6; s.text(ln.slice(3), { size: 12, f: s.bold, gap: 3 }); continue; }
    if (ln.startsWith("- ")) {
      s.room(16);
      s.page.drawText("•", { x: M + 2, y: s.y - 10 * 1.45, size: 10, font: s.font, color: CLAY });
      s.text(ln.slice(2), { x: M + 14, size: 10, gap: 3 });
      continue;
    }
    s.text(ln, { size: 10, gap: 3 });
  }
  s.room(110);
  s.rule(12);
  if (row.signed_at) {
    s.text("Signed", { size: 9, color: SOFT });
    s.text(row.signed_name, { size: 15, f: s.bold });
    s.text(`Typed as a signature on ${day(row.signed_at)}${row.business ? `, for ${row.business}` : ""}.`, { color: SOFT });
  } else {
    s.text("Not signed yet", { f: s.bold });
    s.text("This copy is for reading. Sign it online with the link Brandon sent you.", { color: SOFT });
  }
  return finish(s, title);
}

// site: where the pay link points. → Buffer
export const paperPdf = (row, site) => (isInvoice(row) ? invoicePdf(row, `${site}/sign/${row.token}`) : agreementPdf(row));
