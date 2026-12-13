import { NextResponse } from "next/server";
import { supabaseAdmin, adminConfigured, ADMIN_EMAIL } from "../../../../lib/supabase-admin";
import { createSupabaseServer, portalConfigured } from "../../../../lib/supabase";
import { resolveShareToken } from "../../../../lib/share-aliases";
import { resendConfigured, sendEmail } from "../../../../lib/resend";
import { MUSIC_REQUEST, SAFELIST_URL, cleanPostLink } from "../../../../lib/music-server";

export const dynamic = "force-dynamic";

// "Send Brandon my post link" (components/MusicAsk.js): a client pastes the
// link of the post their video is in, and it lands on Brandon's Today page
// (lib/music-server.js). Who it is from comes from the gallery's share token,
// or from their sign-in. Nothing is sent to the client.
const bad = (error, status = 422) => NextResponse.json({ error }, { status });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request) {
  if (!adminConfigured) return bad("Not set up yet", 503);
  const body = await request.json().catch(() => ({}));
  const url = cleanPostLink(body.url);
  if (!url) return bad("That does not look like a link. Copy the link of your post and paste it here.");

  const db = supabaseAdmin();
  let clientId = "";
  let galleryId = null;
  let via = "home";

  if (body.token) {
    const token = resolveShareToken(String(body.token));
    if (!UUID.test(token)) return bad("That gallery link doesn't look right", 404);
    const { data: g } = await db.from("galleries").select("id, client_id").eq("share_token", token).maybeSingle();
    if (!g?.client_id) return bad("That gallery link doesn't look right", 404);
    clientId = g.client_id; galleryId = g.id; via = "share";
  } else {
    if (!portalConfigured) return bad("Not set up yet", 503);
    const supabase = await createSupabaseServer();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return bad("Sign in first, then send it again.", 401);
    const email = String(user.email || "").toLowerCase();
    if (email === ADMIN_EMAIL) return bad("This is the client's button. You are signed in as Brandon.", 403);
    if (UUID.test(String(body.galleryId || ""))) {
      // Through their own sign-in: only a gallery they can open counts.
      const { data: g } = await supabase.from("galleries").select("id, client_id").eq("id", body.galleryId).maybeSingle();
      if (g?.client_id) { clientId = g.client_id; galleryId = g.id; via = "gallery"; }
    }
    if (!clientId) {
      const { data: c } = await db.from("clients").select("id").eq("email", email).maybeSingle();
      if (!c) return bad("I could not find your page. Text Brandon the link instead.", 404);
      clientId = c.id;
    }
  }

  const path = `/music/${clientId}`;
  const { data: had } = await db.from("site_events").select("id, data, created_at").eq("name", MUSIC_REQUEST).eq("path", path).order("created_at", { ascending: false }).limit(60);
  if ((had || []).some((r) => r.data?.url === url)) return NextResponse.json({ ok: true, again: true });
  const dayAgo = Date.now() - 86400000;
  if ((had || []).filter((r) => new Date(r.created_at).getTime() > dayAgo).length >= 15) return bad("That is a lot of links for one day. Text Brandon the rest.", 429);

  const { error } = await db.from("site_events").insert({ type: "event", name: MUSIC_REQUEST, path, data: { client_id: clientId, gallery_id: galleryId, url, via } });
  if (error) return bad("That did not send. Try once more.", 500);

  // A short note to Brandon, so a link never waits on him opening Today.
  try {
    if (resendConfigured) {
      const { data: c } = await db.from("clients").select("name").eq("id", clientId).maybeSingle();
      const who = String(c?.name || "").trim() || "A client";
      await sendEmail({
        to: ADMIN_EMAIL,
        subject: `${who} posted a video: clear the music`,
        text: `${who} sent the link of a post with your video in it:\n${url}\n\nAdd it to your Safelist (Safelist videos for others, Safelist a video):\n${SAFELIST_URL}\n\nThen tick it off on Today:\nhttps://rothmediaco.com/portal/admin/today`,
      });
    }
  } catch {}

  return NextResponse.json({ ok: true });
}
