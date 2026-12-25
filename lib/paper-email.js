// The emails that carry an invoice, an agreement or a proposal link
// (2026-12-23). Always from brandon@rothventures.co, with that address written
// in the email, and a copy to Brandon. Two ways one goes out, both a tap:
//   Brandon taps "Email it" in Studio and sees it first (api/admin/paper)
//   the client taps "Email me a copy" on their own page (api/paper)

import { COMPANY, billFor, billLines, money, offerDate, offerExpired, offerExpiry, paperTitle } from "./agreements";
import { firstName, wrapHtml } from "./client-email";
import { invoiceNumber, isInvoice, paperName, paperPdf } from "./paper-pdf";
import { QUOTE_DAYS, quoteExpired } from "./quotes";
import { billIdOf } from "./proposal";
import { sendEmail } from "./resend";
import { ADMIN_EMAIL } from "./supabase-admin";
import { EMAIL } from "./site";

const SIGNOFF = `Brandon Roth\nReach me at ${EMAIL} or text 845-549-4425.`;

export const siteOf = (request) => {
  const { origin, hostname } = new URL(request.url);
  return /(^|\.)rothmediaco\.com$/.test(hostname) || hostname === "localhost" ? origin : "https://rothmediaco.com";
};

// → { to, subject, body, cta, papers } for one agreements row.
export function rowEmail(row, site) {
  const hi = `Hi ${firstName(row.client_name, row.client_email)},`;
  const href = `${site}/sign/${row.token}`;
  const base = { to: row.client_email, papers: [row] };
  if (isInvoice(row)) {
    const { due } = billLines(row);
    const no = invoiceNumber(row), what = billFor(row) ? ` for ${billFor(row)}` : "";
    if (row.status === "paid") return { ...base, subject: `Paid invoice ${no} from Roth Media`, body: `${hi}\n\nHere is your paid invoice${what}. It's attached as a PDF you can print or save. Nothing is owed on it. Thank you!`, cta: { label: "Open your invoice", href } };
    return { ...base, subject: `Invoice ${no} from Roth Media: ${money(row.amount_cents)}`, body: `${hi}\n\nHere is your invoice${what}. The total is ${money(row.amount_cents)}${due ? `, due ${due}` : ""}. It's attached as a PDF you can print or save.\n\nYou can pay by card with the button below, or by check made out to ${COMPANY}.`, cta: { label: "Open and pay", href } };
  }
  const title = paperTitle(row);
  if (row.signed_at) return { ...base, subject: `Your signed ${title} with Roth Media`, body: `${hi}\n\nHere is your copy of the ${title} you signed. It's attached as a PDF you can print or save.`, cta: { label: "Open it online", href } };
  const until = offerExpiry(row);
  return { ...base, subject: `Your ${title} from Roth Media`, body: `${hi}\n\nHere is your ${title}. A copy to read or print is attached. When you're ready, sign it online with the button below.${until ? `\n\nIt's good through ${offerDate(until)}.` : ""}`, cta: { label: "Read and sign", href } };
}

// The same for a proposal. Before they sign it is the link alone; after, the
// signed agreement and the bill are attached.
export async function quoteEmail(db, q, site) {
  const hi = `Hi ${firstName(q.name, q.email)},`;
  const href = `${site}/q/${q.token}`;
  const forWho = q.business ? ` for ${q.business}` : "";
  if (q.status === "sent") return { to: q.email, papers: [], subject: `Your proposal from Roth Media${forWho}`, body: `${hi}\n\nHere is your proposal${forWho}. It's one link with four short steps:\n\n1. Read the proposal\n2. Sign the agreement\n3. Pay by card or check\n4. You're booked\n\nYou can print or save your agreement and your invoice there as soon as you sign. The proposal is good for ${QUOTE_DAYS} days.`, cta: { label: "Open your proposal", href } };
  const ids = [...new Set([billIdOf(q), q.agreementId].filter(Boolean))];
  const { data } = await db.from("agreements").select("*").in("id", ids).neq("status", "void");
  const papers = ids.map((id) => (data || []).find((r) => r.id === id)).filter(Boolean);
  const bill = papers.find((r) => r.id === billIdOf(q));
  if (!bill) throw new Error("That proposal's bill isn't here any more");
  const paid = bill.status === "paid";
  return {
    to: q.email, papers,
    subject: paid ? "Your paid invoice and agreement from Roth Media" : `Your agreement and invoice from Roth Media: ${money(bill.amount_cents)}`,
    body: `${hi}\n\nHere are your signed agreement and your ${paid ? "paid " : ""}invoice${forWho}. Both are attached as PDFs you can print or save.${paid ? " Nothing is owed. Thank you!" : `\n\nThe total is ${money(bill.amount_cents)}. You can pay by card with the button below, or by check made out to ${COMPANY}.`}`,
    cta: { label: paid ? "Open it online" : "Open your bill", href },
  };
}

// Why this one can't go out, or "".
export const rowProblem = (row) => (!row || row.status === "void" ? "That one isn't here any more" : offerExpired(row) ? "That one has expired. Make a new one first." : "");
export const quoteProblemToSend = (q) => (!q || !["sent", "signed", "paid"].includes(q.status) ? "That proposal isn't here any more" : quoteExpired(q) ? "That proposal has expired. Edit it to start the days again." : "");

export async function sendPaper(mail, site, { idempotencyKey = "" } = {}) {
  const attachments = await Promise.all(mail.papers.map(async (r) => ({ filename: paperName(r), content: (await paperPdf(r, site)).toString("base64") })));
  return sendEmail({
    to: mail.to, cc: [ADMIN_EMAIL], subject: mail.subject, attachments, idempotencyKey,
    text: `${mail.body}\n\n${mail.cta.label}: ${mail.cta.href}\n\n${SIGNOFF}`,
    html: wrapHtml({ body: mail.body, cta: mail.cta, signoff: SIGNOFF }),
  });
}
