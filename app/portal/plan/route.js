import { NextResponse } from "next/server";
import { createSupabaseServer, portalConfigured } from "../../../lib/supabase";
import { adminConfigured, supabaseAdmin } from "../../../lib/supabase-admin";
import { planPortalUrl } from "../../../lib/plan-status";

export const dynamic = "force-dynamic";

// /portal/plan?id=<agreement id> → Stripe's own page for THEIR plan, already
// signed in: change the card, see receipts, stop the plan. Only the signed-in
// client whose plan it is gets through; anyone else lands on /billing, where
// Stripe asks for their email and a code.
export async function GET(request) {
  const fallback = new URL("/billing", request.url);
  if (!portalConfigured || !adminConfigured) return NextResponse.redirect(fallback);
  try {
    const supabase = await createSupabaseServer();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.email) return NextResponse.redirect(new URL("/portal", request.url));
    const url = await planPortalUrl(supabaseAdmin(), new URL(request.url).searchParams.get("id"), user.email);
    return NextResponse.redirect(url || fallback);
  } catch {
    return NextResponse.redirect(fallback);
  }
}
