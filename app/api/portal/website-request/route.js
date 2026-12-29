import { NextResponse } from "next/server";
import { supabaseAdmin, adminConfigured, ADMIN_EMAIL } from "../../../../lib/supabase-admin";
import { createSupabaseServer, portalConfigured } from "../../../../lib/supabase";
import { resendConfigured, sendEmail } from "../../../../lib/resend";
import { cleanWebsiteLink } from "../../../../lib/website-link";
import { REQUEST_MAX, WEBSITE_REQUEST, requestPath, requestView } from "../../../../lib/website-requests";

export const dynamic = "force-dynamic";

// "Request a change" (components/WebsiteAsk.js): a signed-in client says what
// they want different on their website. It lands on Brandon's Today page and
// in his email. Who it is from comes from their sign-in, never the browser.
const bad = (error, status = 422) => NextResponse.json({ error }, { status });

export async function POST(request) {
  if (!adminConfigured || !portalConfigured) return bad("Not set up yet", 503);
  const body = await request.json().catch(() => ({}));
  const text = String(body.text || "").trim().slice(0, REQUEST_MAX);
  if (!text) return bad("Write what you want changed first.");

  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return bad("Sign in first, then send it again.", 401);
  const email = String(user.email || "").toLowerCase();
  if (email === ADMIN_EMAIL) return bad("This is the client's button. You are signed in as Brandon.", 403);

  const db = supabaseAdmin();
  const { data: c } = await db.from("clients").select("id, name, email, website:inspo->>website").eq("email", email).maybeSingle();
  const site = cleanWebsiteLink(c?.website);
  if (!c || !site) return bad("I could not find your website. Text Brandon at 845-549-4425 instead.", 404);

  const path = requestPath(c.id);
  const { data: had } = await db.from("site_events").select("id, created_at, data").eq("name", WEBSITE_REQUEST).eq("path", path).order("created_at", { ascending: false }).limit(60);
  // A double tap, or the same words sent again while the first is still open.
  const same = (had || []).find((r) => r.data?.text === text && !r.data?.done_at);
  if (same) return NextResponse.json({ ok: true, item: requestView(same) });
  const dayAgo = Date.now() - 86400000;
  if ((had || []).filter((r) => new Date(r.created_at).getTime() > dayAgo).length >= 10) return bad("That is a lot for one day. Text Brandon the rest at 845-549-4425.", 429);

  const { data: row, error } = await db.from("site_events").insert({ type: "event", name: WEBSITE_REQUEST, path, data: { text } }).select("id, created_at, data").single();
  if (error) return bad("That did not send. Try once more.", 500);

  // The email is a nudge; the request is already saved, so a mail failure never loses it.
  try {
    if (resendConfigured) {
      const who = String(c.name || "").trim() || c.email;
      await sendEmail({
        to: ADMIN_EMAIL,
        subject: `${who} wants a website change`,
        text: `${who} wrote:\n\n${text}\n\nTheir site: ${site}\n\nWhen it's done, tick it off on Today so they see it:\nhttps://rothmediaco.com/portal/admin/today`,
      });
    }
  } catch {}

  return NextResponse.json({ ok: true, item: requestView(row) });
}
