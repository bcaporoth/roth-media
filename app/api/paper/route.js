import { NextResponse } from "next/server";
import { rowEmail, rowProblem, sendPaper, siteOf } from "../../../lib/paper-email";
import { resendConfigured } from "../../../lib/resend";
import { adminConfigured, supabaseAdmin } from "../../../lib/supabase-admin";

export const dynamic = "force-dynamic";
const bad = (error, status = 422) => NextResponse.json({ error }, { status });

// "Email me a copy" on the client's own page. It only ever goes to the email
// already on the bill or agreement, never to one typed in the browser.
export async function POST(request) {
  if (!adminConfigured || !resendConfigured) return bad("Email isn't switched on right now. Use Download instead.", 503);
  const b = await request.json().catch(() => ({}));
  const token = String(b.token || "");
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(token)) return bad("That link isn't right");
  const { data: row } = await supabaseAdmin().from("agreements").select("*").eq("token", token).maybeSingle();
  if (rowProblem(row)) return bad("This link isn't active any more. Text Brandon at 845-549-4425.", 404);
  try {
    const site = siteOf(request);
    // Tapping again within the hour doesn't send a second one.
    await sendPaper(rowEmail(row, site), site, { idempotencyKey: `copy-${row.id}-${row.status}-${Math.floor(Date.now() / 3600000)}` });
    return NextResponse.json({ ok: true, sent: row.client_email });
  } catch (e) {
    console.error("paper copy failed", e?.message);
    return bad("Couldn't send it. Use Download, or text Brandon at 845-549-4425.", 502);
  }
}
