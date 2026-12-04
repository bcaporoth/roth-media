import { NextResponse } from "next/server";
import { adminConfigured, supabaseAdmin } from "../../../../lib/supabase-admin";
import { useInvite } from "../../../../lib/portal-invite";

export const dynamic = "force-dynamic";
const bad = (error, status = 422) => NextResponse.json({ error }, { status });

// The "choose a password" page behind an invite link (lib/portal-invite.js).
// The link is the proof of who they are; a wrong or used link gets nothing.
export async function POST(request) {
  if (!adminConfigured) return bad("Not set up", 503);
  const body = await request.json().catch(() => ({}));
  const password = String(body.password || "");
  if (password.length < 8) return bad("Make it at least 8 characters.");
  if (password.length > 72) return bad("Keep it under 72 characters.");
  try {
    const r = await useInvite(supabaseAdmin(), body.key, password);
    if (!r.email) return bad(r.why === "old" ? "This link ran out. Ask Brandon for a new one." : r.why === "used" ? "This link was already used. Sign in with your email and password." : "This link does not work. Ask Brandon for a new one.", 410);
    return NextResponse.json({ ok: true, email: r.email });
  } catch (e) {
    return bad(e.message || "Something went wrong", 500);
  }
}
