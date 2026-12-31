// Video feedback, the server half (lib/video-review-core.js explains it).
//
// Every note and every approval is one site_events row named "video_review"
// (no new table, like website requests in lib/website-requests.js). The public
// stats beacon (/api/t) refuses /portal paths, so reading only
// /portal/review/<gallery id> rows means nobody can slip a made-up note in.
//   data: { kind: "note", media, v, t, text, by, batch, done_at }
//         { kind: "approve", media, v, by }
import { resolveDesign } from "./design";
import { wrapHtml, firstName } from "./client-email";
import { cleanReview, filmName, plural, reviewState } from "./video-review-core";

export * from "./video-review-core";

export const VIDEO_REVIEW = "video_review";
const ROOT = "/portal/review/";
export const reviewPath = (galleryId) => `${ROOT}${galleryId}`;
const SITE = "https://rothmediaco.com";
export const watchLink = (shareToken, mediaId) => `${SITE}/g/${shareToken}?watch=${mediaId}`;
export const studioLink = (galleryId, mediaId) => `${SITE}/portal/admin/gallery/${galleryId}?tab=feedback${mediaId ? `&video=${mediaId}` : ""}`;

// Every note and approval on a gallery, by media id. The database hands back
// 1,000 rows at most per ask, so a busy gallery is read in pages.
export async function reviewRows(db, galleryId) {
  const by = new Map();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("site_events").select("id, created_at, data").eq("name", VIDEO_REVIEW).eq("path", reviewPath(galleryId)).order("id", { ascending: true }).range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const r of data || []) {
      const m = r.data?.media;
      if (!m) continue;
      if (!by.has(m)) by.set(m, []);
      by.get(m).push(r);
    }
    if ((data || []).length < 1000) return by;
  }
}

// What the client's gallery needs: { mediaId: state } for videos up for review.
export async function reviewsForClient(db, gallery) {
  const review = resolveDesign(gallery.design).review;
  const on = Object.keys(review).filter((id) => review[id].on);
  if (!on.length) return {};
  try {
    const rows = await reviewRows(db, gallery.id);
    return Object.fromEntries(on.map((id) => [id, reviewState(review[id], rows.get(id))]));
  } catch {
    return {}; // the gallery itself must still open
  }
}

// Change the review part of a gallery's design. Read fresh right before the
// write, so nothing else on the design is lost.
export async function saveReview(db, galleryId, change) {
  const { data: g, error: readError } = await db.from("galleries").select("design").eq("id", galleryId).maybeSingle();
  if (readError || !g) throw new Error(readError?.message || "Gallery not found");
  const design = resolveDesign(g.design);
  const review = cleanReview(change({ ...design.review }, design));
  const { error } = await db.from("galleries").update({ design: resolveDesign({ ...design, review }) }).eq("id", galleryId);
  if (error) throw new Error(error.message);
  return review;
}

// Tick notes off (or put them back). Scoped to one gallery.
export async function markNotes(db, galleryId, ids, done) {
  const { data: rows, error } = await db.from("site_events").select("id, data").eq("name", VIDEO_REVIEW).eq("path", reviewPath(galleryId)).in("id", ids);
  if (error) throw new Error(error.message);
  for (const r of rows || []) {
    if (r.data?.kind !== "note") continue;
    const data = { ...r.data };
    if (done) data.done_at = data.done_at || new Date().toISOString();
    else delete data.done_at;
    const { error: e } = await db.from("site_events").update({ data }).eq("id", r.id);
    if (e) throw new Error(e.message);
  }
}

// Today → "Video changes": every video with notes not ticked off yet, the
// longest wait first.
export async function openVideoNotes(db) {
  const { data, error } = await db.from("site_events").select("id, created_at, path, data").eq("name", VIDEO_REVIEW).like("path", `${ROOT}%`).eq("data->>kind", "note").is("data->>done_at", null).order("id", { ascending: true }).limit(1000);
  if (error || !data?.length) return [];
  const videos = new Map();
  for (const r of data) {
    const id = r.data.media;
    if (!videos.has(id)) videos.set(id, { media: id, galleryId: r.path.slice(ROOT.length), notes: 0, first: r.data.text, since: r.created_at });
    videos.get(id).notes += 1;
  }
  const list = [...videos.values()];
  const [{ data: media }, { data: galleries }] = await Promise.all([
    db.from("media").select("id, filename").in("id", list.map((x) => x.media)),
    db.from("galleries").select("id, title, design, clients!client_id(name)").in("id", [...new Set(list.map((x) => x.galleryId))]),
  ]);
  const files = new Map((media || []).map((m) => [m.id, m.filename]));
  const gs = new Map((galleries || []).map((g) => [g.id, g]));
  // A deleted video or gallery takes its notes off the list with it.
  return list.filter((x) => files.has(x.media) && gs.has(x.galleryId)).map((x) => {
    const g = gs.get(x.galleryId);
    const f = files.get(x.media);
    return { ...x, video: filmName(f, resolveDesign(g.design).names[f]), gallery: g.title, client: g.clients?.name || "", since: new Date(x.since).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }) };
  });
}

// The email a client gets: "Your changes are in", or the first time a video is
// put up for them. videos: [{ id, title, v }]. The button opens the video.
export function reviewEmail({ name, email, gallery, videos }) {
  const again = videos.some((x) => x.v > 1);
  const one = videos.length === 1;
  const href = watchLink(gallery.share_token, videos[0].id);
  const list = one ? `“${videos[0].title}”` : videos.map((x) => `• ${x.title}`).join("\n");
  const hi = `Hi ${firstName(name, email)},`;
  const line = again
    ? one ? `Your changes are in. The new version of ${list} is ready for you.` : `Your changes are in. These are ready for you:\n${list}`
    : one ? `${list} is ready for you to look over.` : `These videos are ready for you to look over:\n${list}`;
  const how = "Watch it through. If it's good, tap Approve as is. If something is off, pause there and tell me what to change. No login needed.";
  const sign = "— Brandon\nReach me at brandon@rothventures.co";
  const body = [hi, line, how].join("\n\n");
  return {
    subject: again ? `Your changes are in: ${gallery.title}` : `Ready for your review: ${gallery.title}`,
    text: `${body}\n\n${href}\n\n${sign}`,
    html: wrapHtml({ body, cta: { label: one ? "Watch it" : `Watch ${plural(videos.length, "video")}`, href }, signoff: sign }),
  };
}
