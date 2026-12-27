import { NextResponse } from "next/server";
import { isAdminRequest } from "../../../../lib/admin-guard";
import { isNoEmail } from "../../../../lib/no-email";
import { logPaper } from "../../../../lib/paper-history";
import { quoteEmail, quoteProblemToSend, rowEmail, rowProblem, sendPaper, siteOf } from "../../../../lib/paper-email";
import { paperName } from "../../../../lib/paper-pdf";
import { getQuote } from "../../../../lib/quotes-server";
import { resendConfigured } from "../../../../lib/resend";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { clip } from "../../../../lib/visitor";

export const dynamic = "force-dynamic";
const bad = (error, status = 422) => NextResponse.json({ error }, { status });
const UUID = /^[0-9a-f-]{36}$/i;

// Studio → "Email it" on a bill, an agreement or a proposal.
//   { action: "preview", id | quote } → the email, nothing sent
//   { action: "send", id | quote, subject, body } → sends what Brandon saw
export async function POST(request) {
  if (!(await isAdminRequest())) return bad("Not authorized", 401);
  const b = await request.json().catch(() => ({}));
  if (!["preview", "send"].includes(b.action)) return bad("Unknown action", 400);
  const db = supabaseAdmin(), site = siteOf(request);
  try {
    let mail;
    if (UUID.test(String(b.quote || ""))) {
      const q = await getQuote(db, b.quote);
      const why = quoteProblemToSend(q);
      if (why) return bad(why, 404);
      mail = await quoteEmail(db, q, site);
    } else if (UUID.test(String(b.id || ""))) {
      const { data: row } = await db.from("agreements").select("*").eq("id", b.id).maybeSingle();
      const why = rowProblem(row);
      if (why) return bad(why, 404);
      mail = rowEmail(row, site);
    } else return bad("Which one?");
    if (!mail.to || isNoEmail(mail.to)) return bad("Add their email first.");
    if (b.action === "preview") return NextResponse.json({ ok: true, to: mail.to, subject: mail.subject, body: mail.body, button: mail.cta.label, files: mail.papers.map((r) => ({ name: paperName(r), href: `/sign/${r.token}/pdf` })) });
    if (!resendConfigured) return bad("Email isn't set up here. Copy the link and send it yourself.", 503);
    const subject = clip(b.subject, 200), body = clip(b.body, 4000);
    if (!subject || !body) return bad("The email needs a subject and some words");
    await sendPaper({ ...mail, subject, body }, site);
    for (const r of mail.papers) await logPaper(db, r.id, "emailed", "brandon");
    return NextResponse.json({ ok: true, sent: mail.to });
  } catch (e) {
    return bad(e?.message || "Couldn't send it", 502);
  }
}
