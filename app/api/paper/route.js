import { NextResponse } from "next/server";
import { isAdminRequest } from "../../../lib/admin-guard";
import { logPaper } from "../../../lib/paper-history";
import { rowEmail, rowProblem, sendPaper, siteOf } from "../../../lib/paper-email";
import { isNoEmail } from "../../../lib/no-email";
import { resendConfigured } from "../../../lib/resend";
import { adminConfigured, supabaseAdmin } from "../../../lib/supabase-admin";

export const dynamic = "force-dynamic";
const bad = (error, status = 422) => NextResponse.json({ error }, { status });

// "Email me a copy" on the client's own page. It only ever goes to the email
// already on the bill or agreement, never to one typed in the browser.
export async function POST(request) {
  const b = await request.json().catch(() => ({}));
  const token = String(b.token || "");
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(token)) return bad("That link isn't right");
  // The page itself saying it was opened (components/SeenPing.js). Not when it's Brandon looking.
  if (b.seen) {
    if (adminConfigured && !(await isAdminRequest())) {
      const db = supabaseAdmin();
      const { data: seen } = await db.from("agreements").select("id").eq("token", token).neq("status", "void").maybeSingle();
      if (seen) await logPaper(db, seen.id, "opened");
    }
    return NextResponse.json({ ok: true });
  }
  if (!adminConfigured || !resendConfigured) return bad("Email isn't switched on right now. Use Download instead.", 503);
  const { data: row } = await supabaseAdmin().from("agreements").select("*").eq("token", token).maybeSingle();
  if (rowProblem(row)) return bad("This link isn't active any more. Text Brandon at 845-549-4425.", 404);
  if (isNoEmail(row.client_email)) return bad("There's no email on this one. Use Download instead.");
  try {
    const site = siteOf(request);
    // Tapping again within the hour doesn't send a second one.
    await sendPaper(rowEmail(row, site), site, { idempotencyKey: `copy-${row.id}-${row.status}-${Math.floor(Date.now() / 3600000)}` });
    await logPaper(supabaseAdmin(), row.id, "emailed", "client");
    return NextResponse.json({ ok: true, sent: row.client_email });
  } catch (e) {
    console.error("paper copy failed", e?.message);
    return bad("Couldn't send it. Use Download, or text Brandon at 845-549-4425.", 502);
  }
}
