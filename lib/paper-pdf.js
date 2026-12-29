// Invoices and agreements as a letter-size PDF (2026-12-23, Brandon: Warren
// has to "be able to print an invoice out… downloadable from there and sent
// to his email"). One file does all three: /sign/<token>/pdf opens it to
// print, ?download=1 saves it, and lib/paper-email.js attaches it.

import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFString, rgb } from "pdf-lib";
import { BRAND, COMPANY, agreementText, billLines, money, paperTitle } from "./agreements";
import { realEmail } from "./no-email";
import { paidHow } from "./paid-by-hand";
import { EMAIL } from "./site";

const PHONE = "845-549-4425";
const W = 612, H = 792, M = 56; // letter, in points
const INK = rgb(0.1, 0.09, 0.07), SOFT = rgb(0.4, 0.37, 0.33), LINE = rgb(0.82, 0.79, 0.74), CLAY = rgb(0.64, 0.29, 0.15);
const ORANGE = rgb(0.91, 0.46, 0.16), CREAM = rgb(0.975, 0.955, 0.925), GREEN = rgb(0.13, 0.45, 0.28), GREEN_BG = rgb(0.89, 0.95, 0.91);
const asset = (...p) => readFile(path.join(process.cwd(), ...p));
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
  const what = isInvoice(row) ? `Invoice-${invoiceNumber(row)}` : paperTitle(row).replace(/\s+/g, "-");
  return `Roth-Media-${what}-${who}.pdf`;
}

async function sheet(row, title) {
  const doc = await PDFDocument.create();
  // Dated from the record, not from when someone tapped Print.
  const made = new Date(row.paid_at || row.signed_at || row.created_at);
  doc.setTitle(title); doc.setAuthor(BRAND); doc.setCreationDate(made); doc.setModificationDate(made);
  // Manrope, the same type as the website (lib/fonts).
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await asset("lib/fonts/Manrope-Regular.ttf"), { subset: true });
  const bold = await doc.embedFont(await asset("lib/fonts/Manrope-Bold.ttf"), { subset: true });
  const known = new Set(font.getCharacterSet());
  // The font has no emoji or arrows; drop what it can't draw.
  const clean = (s) => [...String(s ?? "").replace(/→/g, "to").replace(/\s/g, " ")].filter((c) => known.has(c.codePointAt(0))).join("").replace(/ +/g, " ").trim();
  const s = { doc, font, bold, page: null, y: 0 };

  // Every page starts with the orange edge along the top.
  s.newPage = () => { s.page = doc.addPage([W, H]); s.page.drawRectangle({ x: 0, y: H - 7, width: W, height: 7, color: ORANGE }); s.y = H - M; };
  s.room = (h) => { if (s.y - h < M) s.newPage(); };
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
  s.clean = clean;
  s.link = (url, x, y, width, height) => s.page.node.addAnnot(doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, y, x + width, y + height], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(url) } })));
  s.right = (text, y, size, f = font, color = INK, inset = 0) => { const t = clean(text); s.page.drawText(t, { x: W - M - inset - f.widthOfTextAtSize(t, size), y, size, font: f, color }); };
  s.rule = (gap = 14) => { s.y -= gap; s.page.drawLine({ start: { x: M, y: s.y }, end: { x: W - M, y: s.y }, thickness: 0.8, color: LINE }); s.y -= gap; };

  s.newPage();
  const logo = await doc.embedPng(await asset("public/brand/wordmark-on-light.png"));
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
  const { title, items, rows, included, notes, due } = billLines(row);
  const s = await sheet(row, `Invoice ${no}`);
  const total = money(row.amount_cents);
  s.right("Invoice", s.y - 25, 28, s.bold);
  s.right(no, s.y - 43, 10, s.font, SOFT);
  s.y -= Math.max(s.head, 43) + 22;

  // The answer first: how much, and by when (or that it is paid).
  const bandH = 78, bandY = s.y - bandH;
  s.page.drawRectangle({ x: M, y: bandY, width: W - 2 * M, height: bandH, color: paid ? GREEN_BG : CREAM });
  s.page.drawRectangle({ x: M, y: bandY, width: 4, height: bandH, color: paid ? GREEN : ORANGE });
  const at = (text, x, y, size, f = s.font, color = INK) => s.page.drawText(s.clean(text), { x, y, size, font: f, color });
  at(paid ? "Paid in full" : "Total due", M + 24, bandY + 55, 10, s.bold, paid ? GREEN : SOFT);
  at(money(paid ? row.paid_cents || row.amount_cents : row.amount_cents), M + 24, bandY + 17, 34, s.bold);
  const facts = [["Invoice date", day(row.created_at)], paid ? ["Paid on", day(row.paid_at || row.created_at)] : ["Due", due || "On receipt"]];
  facts.forEach(([k, v], i) => {
    at(k, 366, bandY + 58 - i * 32, 9, s.font, SOFT);
    at(v, 366, bandY + 45 - i * 32, 10.5, s.bold);
  });
  s.y = bandY - 18;

  // Who it is to and from, side by side.
  const top = s.y;
  const party = (x, label, name, lines) => {
    s.y = top;
    const o = { x, width: 230 };
    s.text(label, { ...o, size: 9, color: SOFT, gap: 2 });
    s.text(name, { ...o, size: 11.5, f: s.bold });
    for (const l of lines) s.text(l, { ...o, size: 10 });
    return s.y;
  };
  const a = party(M, "Bill to", row.business || row.client_name, [row.business ? row.client_name : "", realEmail(row.client_email)]);
  const b = party(320, "From", BRAND, [COMPANY, EMAIL, PHONE]);
  s.y = Math.min(a, b) - 18;

  // What it is for.
  s.page.drawRectangle({ x: M, y: s.y - 24, width: W - 2 * M, height: 24, color: INK });
  at("What it's for", M + 14, s.y - 15.5, 9.5, s.bold, rgb(1, 1, 1));
  const amt = "Amount";
  at(amt, W - M - 14 - s.bold.widthOfTextAtSize(amt, 9.5), s.y - 15.5, 9.5, s.bold, rgb(1, 1, 1));
  s.y -= 34;
  const bullets = (list, x, width = W - M - 80 - x) => list.forEach((it) => {
    s.room(16);
    s.page.drawRectangle({ x: x + 1, y: s.y - 9.6, width: 3, height: 3, color: ORANGE });
    s.text(it, { x: x + 12, width, size: 9.5, lead: 1.35, color: SOFT, gap: 1.5 });
  });
  const priced = rows.length ? rows : [{ name: title, cents: row.amount_cents, details: [] }];
  priced.forEach((r, i) => {
    s.room(r.details.length ? 34 : 18); // a name never sits alone at the foot of a page
    s.right(money(r.cents), s.y - 12 * 1.45, 12, s.bold, INK, 14);
    s.text(r.name, { x: M + 14, width: 360, size: 12, f: s.bold, gap: r.details.length ? 2 : 0 });
    bullets(r.details, M + 14);
    s.y -= i < priced.length - 1 ? 8 : 2;
  });
  bullets(items, M + 14);
  if (included.length) {
    s.y -= 6; s.room(34);
    s.text("Also included", { x: M + 14, size: 10, f: s.bold, gap: 2 });
    bullets(included, M + 14);
  }
  s.rule(12);
  s.room(30);
  s.right(total, s.y - 14, 16, s.bold, INK, 14);
  const tw = s.bold.widthOfTextAtSize(total, 16);
  s.right("Total", s.y - 13, 10.5, s.font, SOFT, tw + 30);
  s.y -= 28;
  if (notes.length) {
    s.room(40);
    s.text("Good to know", { size: 11, f: s.bold, gap: 3 });
    bullets(notes, M, W - 2 * M - 12);
    s.y -= 12;
  }

  if (paid) {
    const how = paidHow(row);
    s.text("Thank you!", { size: 14, f: s.bold, gap: 3 });
    s.text(`Payment received ${day(row.paid_at || row.created_at)}${how ? ` (${how})` : ""}. Nothing is owed on this invoice.`);
  } else {
    s.room(115);
    s.text("Two ways to pay", { size: 13, f: s.bold, gap: 8 });
    const y = s.y;
    const way = (x, name, lines) => {
      s.y = y;
      s.text(name, { x, width: 232, f: s.bold, gap: 2 });
      for (const [t, o] of lines) s.text(t, { x, width: 232, size: 10, ...o });
      return s.y;
    };
    const l = way(M, "By check", [[`Make it out to ${COMPANY}.`], [`Write ${no} on it.`], [`Hand it to me, or text me for where to mail it.`]]);
    const r = way(320, "By card, Apple Pay or Google Pay", [["Open this link:"], [payUrl.replace(/^https?:\/\//, ""), { f: s.bold, color: CLAY }]]);
    // The whole link is tappable on a phone or computer.
    s.link(payUrl, 320, r, 236, y - r);
    s.y = Math.min(l, r);
  }
  s.y -= 12;
  s.text(`Questions? Reach me, Brandon Roth, at ${EMAIL} or text ${PHONE}.`, { size: 10, color: SOFT });
  return finish(s, no);
}

async function agreementPdf(row) {
  const title = paperTitle(row);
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
    s.text(`Typed as a signature on ${day(row.signed_at)}${row.business ? `, for ${String(row.business).replace(/\.$/, "")}` : ""}.`, { color: SOFT });
  } else {
    s.text("Not signed yet", { f: s.bold });
    s.text("This copy is for reading. Sign it online with the link Brandon sent you.", { color: SOFT });
  }
  return finish(s, title);
}

// site: where the pay link points. → Buffer
export const paperPdf = (row, site) => (isInvoice(row) ? invoicePdf(row, `${site}/sign/${row.token}`) : agreementPdf(row));
