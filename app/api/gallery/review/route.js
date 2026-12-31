import { NextResponse } from "next/server";
import { supabaseAdmin, adminConfigured, ADMIN_EMAIL } from "../../../../lib/supabase-admin";
import { createSupabaseServer, portalConfigured } from "../../../../lib/supabase";
import { resolveShareToken } from "../../../../lib/share-aliases";
import { resendConfigured, sendEmail } from "../../../../lib/resend";
import { isAdminRequest } from "../../../../lib/admin-guard";
import { resolveDesign } from "../../../../lib/design";
import { NOTE_MAX, NOTES_PER_SEND, VIDEO_REVIEW, clock, filmName, plural, reviewPath, reviewRows, reviewState, studioLink } from "../../../../lib/video-review";

export const dynamic = "force-dynamic";

// "Request a change" / "Approve as is" on one video (components/VideoReview.js).
// The gallery's share token, or a sign-in that can open the gallery, says which
// gallery it is. It lands on the gallery's Feedback tab and Brandon's Today
// page, and he gets one email per send.
//   { token | galleryId, media, v, kind: "notes" | "approve", batch, name, notes: [{ t, text }] }
const bad = (error, status = 422) => NextResponse.json({ error }, { status });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PER_DAY = 200; // rows on one gallery in 24 hours
const COLS = "id, title, design";

export async function POST(request) {
  if (!adminConfigured) return bad("Not set up yet", 503);
  const body = await request.json().catch(() => ({}));
  const media = String(body.media || "");
  const batch = String(body.batch || "");
  if (!UUID.test(media) || !UUID.test(batch) || !["notes", "approve"].includes(body.kind)) return bad("Bad request");

  const db = supabaseAdmin();
  const admin = await isAdminRequest();
  let gallery = null;
  let by = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (admin) by = "Brandon";

  if (body.token) {
    const token = resolveShareToken(String(body.token));
    if (!UUID.test(token)) return bad("That gallery link doesn't look right", 404);
    ({ data: gallery } = await db.from("galleries").select(COLS).eq("share_token", token).maybeSingle());
  } else {
    if (!portalConfigured || !UUID.test(String(body.galleryId || ""))) return bad("Bad request");
    const supabase = await createSupabaseServer();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return bad("Sign in first, then send it again.", 401);
    // Through their own sign-in: only a gallery they can open counts.
    ({ data: gallery } = await (admin ? db : supabase).from("galleries").select(COLS).eq("id", body.galleryId).maybeSingle());
    if (!admin) {
      const email = String(user.email || "").toLowerCase();
      const { data: c } = await db.from("clients").select("name").eq("email", email).maybeSingle();
      by = String(c?.name || "").trim() || email;
    }
  }
  if (!gallery) return bad("That gallery isn't there any more", 404);
  if (!by) return bad("Type your name first, so Brandon knows who it's from.");

  const design = resolveDesign(gallery.design);
  const entry = design.review[media];
  const { data: file } = await db.from("media").select("id, filename").eq("id", media).eq("gallery_id", gallery.id).maybeSingle();
  if (!entry?.on || !file) return bad("This video isn't up for changes any more. Text Brandon at 845-549-4425.", 409);
  if (Number(body.v) !== entry.v) return bad("A newer version of this video is up. Reload the page to see it.", 409);

  const rows = await reviewRows(db, gallery.id).catch(() => null);
  if (!rows) return bad("That did not send. Try once more.", 500);
  const mine = rows.get(media) || [];
  // The same send twice (a double tap, or a retry after a dropped connection).
  if (mine.some((r) => r.data.batch === batch)) return NextResponse.json({ ok: true, state: reviewState(entry, mine) });

  let fresh;
  if (body.kind === "approve") {
    if (reviewState(entry, mine).status === "approved") return NextResponse.json({ ok: true, state: reviewState(entry, mine) });
    fresh = [{ kind: "approve", media, v: entry.v, by, batch }];
  } else {
    fresh = (Array.isArray(body.notes) ? body.notes : []).slice(0, NOTES_PER_SEND)
      .map((n) => ({ kind: "note", media, v: entry.v, t: typeof n?.t === "number" && n.t >= 0 && n.t < 86400 ? Math.round(n.t * 10) / 10 : null, text: String(n?.text || "").trim().slice(0, NOTE_MAX), by, batch }))
      .filter((n) => n.text);
    if (!fresh.length) return bad("Write what you want changed first.");
  }
  const dayAgo = Date.now() - 86400000;
  const today = [...rows.values()].flat().filter((r) => new Date(r.created_at).getTime() > dayAgo).length;
  if (today + fresh.length > PER_DAY) return bad("That is a lot for one day. Text Brandon the rest at 845-549-4425.", 429);

  const { data: added, error } = await db.from("site_events").insert(fresh.map((data) => ({ type: "event", name: VIDEO_REVIEW, path: reviewPath(gallery.id), data }))).select("id, created_at, data");
  if (error) return bad("That did not send. Try once more.", 500);

  // The email is a nudge; the notes are already saved, so a mail failure never
  // loses them. Brandon's own notes don't email him.
  if (!admin && resendConfigured) {
    const video = filmName(file.filename, design.names[file.filename]);
    const which = `“${video}”${entry.v > 1 ? ` (version ${entry.v})` : ""} in ${gallery.title}`;
    try {
      await sendEmail({
        to: ADMIN_EMAIL,
        ...(body.kind === "approve"
          ? { subject: `${by} approved “${video}”`, text: `${by} approved ${which} as is.\n\n${studioLink(gallery.id, media)}` }
          : { subject: `${by} wants ${plural(fresh.length, "change")} on “${video}”`, text: `${by} asked for ${plural(fresh.length, "change")} on ${which}:\n\n${fresh.map((n) => `${n.t === null ? "Whole video" : clock(n.t)}: ${n.text}`).join("\n\n")}\n\nWatch it with the notes beside it, and tick them off:\n${studioLink(gallery.id, media)}` }),
        idempotencyKey: `video-review-${batch}`,
      });
    } catch {}
  }
  return NextResponse.json({ ok: true, state: reviewState(entry, [...mine, ...(added || [])]) });
}
