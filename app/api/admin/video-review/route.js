import { NextResponse } from "next/server";
import { supabaseAdmin, ADMIN_EMAIL } from "../../../../lib/supabase-admin";
import { isAdminRequest } from "../../../../lib/admin-guard";
import { r2Configured, signedUrl, photoKey } from "../../../../lib/r2";
import { resolveDesign } from "../../../../lib/design";
import { isUuid } from "../../../../lib/gallery-admin";
import { resendConfigured, sendEmail } from "../../../../lib/resend";
import { readyRecipients } from "../../../../lib/ready-send";
import { VIDEO_REVIEW, filmName, markNotes, reviewEmail, reviewPath, reviewRows, reviewState, saveReview } from "../../../../lib/video-review";

export const dynamic = "force-dynamic";

// Studio → a gallery → Feedback (components/ReviewDesk.js). Every action
// answers with the whole list again, so the screen is never out of step.
// Uploading a new version lives with the other file work, in /api/admin/gallery.
const bad = (error, status = 422) => NextResponse.json({ error }, { status });
const jpgName = (f) => f.replace(/\.[^.]+$/, "") + ".jpg";

async function board(db, galleryId) {
  const [{ data: g, error }, { data: media, error: mediaError }, rows] = await Promise.all([
    db.from("galleries").select("id, design").eq("id", galleryId).maybeSingle(),
    db.from("media").select("id, filename, section").eq("gallery_id", galleryId).eq("kind", "video").order("position", { ascending: true }),
    reviewRows(db, galleryId),
  ]);
  if (error || mediaError) throw new Error((error || mediaError).message);
  if (!g) return null;
  const design = resolveDesign(g.design);
  const { recipients } = await readyRecipients(db, galleryId);
  return {
    people: recipients.map((p) => p.name || p.email),
    videos: await Promise.all((media || []).map(async (m) => {
      const entry = design.review[m.id];
      const orig = photoKey(galleryId, "orig", m.filename);
      const sign = (key, opts) => (r2Configured ? signedUrl(key, opts).catch(() => null) : null);
      return {
        id: m.id,
        filename: m.filename,
        name: filmName(m.filename, design.names[m.filename]),
        album: m.section || "",
        on: Boolean(entry?.on),
        told: entry?.told || 0,
        ...reviewState(entry, rows.get(m.id)),
        thumbUrl: await sign(photoKey(galleryId, "thumb", jpgName(m.filename))),
        viewUrl: await sign(orig, { contentType: "video/mp4" }), // so an iPhone .mov plays in Chrome too
        rawUrl: await sign(orig),
      };
    })),
  };
}

export async function POST(request) {
  if (!(await isAdminRequest())) return bad("Not authorized", 403);
  const body = await request.json().catch(() => ({}));
  const { galleryId } = body;
  if (!isUuid(galleryId)) return bad("Bad request");
  const db = supabaseAdmin();
  const done = async (extra = {}) => {
    const b = await board(db, galleryId);
    return b ? NextResponse.json({ ok: true, ...b, ...extra }) : bad("Gallery not found", 404);
  };
  try {
    if (body.action === "list") return await done();

    // Put videos up for review, or take them down. Their notes are kept.
    if (body.action === "set") {
      const ids = (Array.isArray(body.media) ? body.media : []).filter(isUuid).slice(0, 500);
      if (!ids.length) return bad("Pick a video first");
      const { data: films, error } = await db.from("media").select("id").eq("gallery_id", galleryId).eq("kind", "video").in("id", ids);
      if (error) throw new Error(error.message);
      if (!films?.length) return bad("Those videos aren't in this gallery", 404);
      await saveReview(db, galleryId, (r) => {
        for (const { id } of films) r[id] = { v: 1, told: 0, ...r[id], on: body.on === true };
        return r;
      });
      return await done();
    }

    if (body.action === "tick") {
      const id = Number(body.id);
      if (!Number.isInteger(id)) return bad("Bad request");
      await markNotes(db, galleryId, [id], body.done === true);
      return await done();
    }

    if (body.action === "remove-note") {
      const id = Number(body.id);
      if (!Number.isInteger(id)) return bad("Bad request");
      const { error } = await db.from("site_events").delete().eq("name", VIDEO_REVIEW).eq("path", reviewPath(galleryId)).eq("data->>kind", "note").eq("id", id);
      if (error) throw new Error(error.message);
      return await done();
    }

    // "Your changes are in": one email per person about every version they
    // haven't been told about and haven't answered yet.
    if (body.action === "tell") {
      if (!resendConfigured) return bad("Email isn't set up on this server (RESEND_API_KEY).", 500);
      const b = await board(db, galleryId);
      if (!b) return bad("Gallery not found", 404);
      const news = b.videos.filter((x) => x.on && x.status === "waiting" && x.told < x.v);
      if (!news.length) return bad("They already know about every video that's up.");
      const { gallery, recipients } = await readyRecipients(db, galleryId);
      if (!recipients.length) return bad("Nobody on this gallery has an email yet. Copy the link and text it to them.");
      const results = [];
      for (const p of recipients) {
        const mail = reviewEmail({ name: p.name, email: p.email, gallery, videos: news.map((x) => ({ id: x.id, title: x.name, v: x.v })) });
        try {
          await sendEmail({ to: p.email, cc: [ADMIN_EMAIL], ...mail });
          results.push({ name: p.name || p.email, sent: true });
        } catch (err) {
          results.push({ name: p.name || p.email, sent: false, error: err.message });
        }
      }
      if (results.some((r) => r.sent)) {
        await saveReview(db, galleryId, (r) => {
          for (const x of news) if (r[x.id]) r[x.id].told = x.v;
          return r;
        });
      }
      return await done({ results });
    }
  } catch (err) {
    return bad(err.message || "That did not save. Try once more.", 500);
  }
  return bad("Unknown action", 400);
}
