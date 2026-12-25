import { notFound, redirect } from "next/navigation";
import { musicLinkFor } from "../../../lib/music-server";
import { galleryLock } from "../../../lib/gallery-lock";
import { resolveShareToken } from "../../../lib/share-aliases";
import GalleryBeacon from "../../../components/GalleryBeacon";
import { SharedAlbum, SharingOff } from "../../../components/ShareViews";
import { designSkin, resolveDesign, sharingOn, saveNameFor, withPreviewLook } from "../../../lib/design";
import { isAdminRequest } from "../../../lib/admin-guard";
import { createSupabaseServer, portalConfigured } from "../../../lib/supabase";
import { REVIEW_URL } from "../../../lib/site";
import { adminConfigured, supabaseAdmin } from "../../../lib/supabase-admin";
import { r2Configured, signedUrl, photoKey, getDims, keyExists } from "../../../lib/r2";
import { guestLinkForGallery } from "../../../lib/guest";
import { galleryBrand } from "../../../lib/brand-server";
import { onlineUntilText } from "../../../lib/gallery-access";
import { readAlbumParam, sectionMatches, splitAlbum } from "../../../lib/albums";
import { isNoEmail } from "../../../lib/no-email";
import { claimMatches } from "../../../lib/gallery-claim";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params, searchParams }) {
  const base = {
    robots: { index: false },
    openGraph: {
      title: "Your gallery — Roth Media",
      description: "Watch, view, and download your photos and films from Roth Media.",
      images: [{ url: "https://rothmediaco.com/og-card.png", width: 1200, height: 630 }],
      siteName: "Roth Media",
    },
    twitter: { card: "summary_large_image" },
  };
  try {
    const { token } = await params.then((p) => ({ ...p, token: resolveShareToken(p.token) }));
    if (!adminConfigured || !/^[0-9a-f-]{36}$/.test(token)) return base;
    const db = supabaseAdmin();
    const { data: gallery } = await db
      .from("galleries")
      .select("id, title, cover_filename, design")
      .eq("share_token", token)
      .maybeSingle();
    if (!gallery) return base;
    if (!sharingOn(gallery.design)) return { ...base, title: "Private gallery" }; // sharing off: no name, no picture
    // A link to one photo or film (?photo=…) previews that one (2026-12-22).
    const photoQ = String((await searchParams)?.photo || "");
    if (photoQ) {
      const { data: one } = await db.from("media").select("filename, kind").eq("gallery_id", gallery.id).eq("filename", photoQ).limit(1).maybeSingle();
      if (one) {
        const called = resolveDesign(gallery.design).names[one.filename] || (one.kind === "video" ? "A film" : "A photo");
        const name = `${called} — ${gallery.title}`;
        return {
          ...base,
          title: name,
          openGraph: { ...base.openGraph, title: `${name} — Roth Media`, images: [{ url: `https://rothmediaco.com/g/${token}/og?photo=${encodeURIComponent(one.filename)}` }] },
        };
      }
    }
    // A link to one album (?album=…) names that album and shows its photo
    // in the preview; otherwise the gallery's cover (2026-11-09).
    const albumQ = String((await searchParams)?.album || "");
    const want = readAlbumParam(albumQ);
    let albumTitle = "";
    if (want) {
      const { data: media } = await db.from("media").select("section").eq("gallery_id", gallery.id);
      const hit = (media || []).find((m) => sectionMatches(m.section, want));
      if (hit) {
        const { day, folder } = splitAlbum(hit.section);
        albumTitle = want.folder ? `${day} › ${folder}` : day;
      }
    }
    const name = albumTitle ? `${albumTitle} — ${gallery.title}` : gallery.title;
    const image = `https://rothmediaco.com/g/${token}/og${albumTitle ? `?album=${encodeURIComponent(albumQ)}` : ""}`;
    const images = albumTitle || gallery.cover_filename ? [{ url: image }] : base.openGraph.images;
    // Layout template appends "— Roth Media" to <title>; og:title is verbatim.
    return {
      ...base,
      title: name,
      description: "Watch, view, and download your photos and films from Roth Media.",
      openGraph: { ...base.openGraph, title: `${name} — Roth Media`, images },
    };
  } catch {
    return base;
  }
}

const dateFmt = (d) =>
  new Date(d).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

// Public share-link gallery: anyone with the token URL can view and
// download — no login. Token is an unguessable uuid.
export default async function SharedGalleryPage({ params, searchParams }) {
  const { token } = await params.then((p) => ({ ...p, token: resolveShareToken(p.token) }));
  if (!adminConfigured || !r2Configured) notFound();
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();

  const db = supabaseAdmin();
  const { data: gallery } = await db
    .from("galleries")
    .select("id, client_id, title, event_date, cover_filename, zip_key, design, ready_sent_at, created_at")
    .eq("share_token", token)
    .maybeSingle();
  if (!gallery) notFound();

  // Look tab → Phone preview: Brandon's unsaved look, shown only to him.
  const lookQ = String((await searchParams)?.look || "");
  if (lookQ && (await isAdminRequest())) gallery.design = withPreviewLook(gallery.design, lookQ);

  // Claim link (lib/gallery-claim.js): the box only shows when the link
  // carries the right code AND the gallery's client still has no email.
  let claim = null;
  const claimQ = String((await searchParams)?.claim || "");
  if (claimQ && gallery.client_id) {
    const { data: owner } = await db.from("clients").select("name, email").eq("id", gallery.client_id).maybeSingle();
    if (owner && isNoEmail(owner.email) && claimMatches(claimQ, gallery.id, owner.email)) claim = { code: claimQ, name: String(owner.name || "").trim() };
  }

  // Sharing off (lib/design.js sharingOn): the link only works for someone who
  // is on the gallery and signed in, who goes to it in the portal. Brandon and
  // a client opening their claim link still get in.
  const canShare = sharingOn(gallery.design);
  if (!canShare && !claim && !(await isAdminRequest())) {
    const inside = `/portal/gallery/${gallery.id}`;
    if (portalConfigured) {
      const supabase = await createSupabaseServer();
      const { data: { user } } = await supabase.auth.getUser();
      const { data: theirs } = user ? await supabase.from("galleries").select("id").eq("id", gallery.id).maybeSingle() : { data: null };
      if (theirs) {
        const sp = await searchParams;
        const q = new URLSearchParams();
        for (const k of ["album", "photo"]) if (typeof sp?.[k] === "string") q.set(k, sp[k]);
        redirect(q.size ? `${inside}?${q}` : inside);
      }
    }
    return <SharingOff signIn={`/portal?next=${encodeURIComponent(inside)}`} />;
  }

  const skin = designSkin(gallery.design);

  // `section` arrives with supabase/sections.sql — fall back to a flat
  // album until that migration has run.
  let { data: media, error: mediaError } = await db
    .from("media")
    .select("filename, kind, section")
    .eq("gallery_id", gallery.id)
    .order("position", { ascending: true });
  if (mediaError) {
    ({ data: media } = await db
      .from("media")
      .select("filename, kind")
      .eq("gallery_id", gallery.id)
      .order("position", { ascending: true }));
  }

  const jpgName = (f) => f.replace(/\.[^.]+$/, "") + ".jpg";

  const lock = await galleryLock(db, gallery);
  const dims = await getDims(gallery.id);
  const names = resolveDesign(gallery.design).names; // names Brandon gave single photos/films
  const items = await Promise.all(
    (media || []).map(async (m) => {
      const thumb = photoKey(gallery.id, "thumb", jpgName(m.filename));
      const web =
        m.kind === "video"
          ? photoKey(gallery.id, "orig", m.filename)
          : photoKey(gallery.id, "web", jpgName(m.filename));
      // Films only get a thumbUrl when their poster frame is really there
      // (older films have none) — the viewer then falls back to the cover.
      const thumbOk = m.kind === "video" ? await keyExists(thumb) : true;
      const [thumbUrl, webUrl, downloadUrl] = await Promise.all([
        thumbOk ? signedUrl(thumb).catch(() => null) : Promise.resolve(null),
        signedUrl(web),
        // Locked (lib/gallery-lock.js): no original-file link leaves the server.
        lock ? Promise.resolve(null) : signedUrl(photoKey(gallery.id, "orig", m.filename), {
          download: saveNameFor(m.filename, names[m.filename]),
        }),
      ]);
      const [w, h] = dims[m.filename] || [];
      return { filename: m.filename, name: names[m.filename] || null, saveName: saveNameFor(m.filename, names[m.filename]), kind: m.kind, section: m.section || null, thumbUrl, webUrl, downloadUrl, w: w || null, h: h || null };
    })
  );

  const coverUrl = gallery.cover_filename
    ? await signedUrl(photoKey(gallery.id, "web", gallery.cover_filename)).catch(
        () => null
      )
    : null;

  const zipUrl = gallery.zip_key && !lock
    ? await signedUrl(gallery.zip_key, {
        download: `${gallery.title.replace(/[^\w\s-]/g, "")}.zip`,
      }).catch(() => null)
    : null;

  const guestLink = await guestLinkForGallery(db, gallery.id);

  // Their Epidemic Sound invite link (lib/music-link.js), on the share link too:
  // most clients open the gallery this way, with no login.
  let musicLink = "";
  if (gallery.client_id && items.some((i) => i.kind === "video")) {
    musicLink = await musicLinkFor(db, gallery.client_id);
  }

  // Film-only galleries: the chosen cover is the FALLBACK poster for a film
  // that has no frame of its own (PortalGallery prefers each film's own frame),
  // so "Set cover" updates the tile below the hero too.
  const allVideos = items.length > 0 && items.every((i) => i.kind === "video");
  const videoPoster =
    allVideos && gallery.cover_filename
      ? await signedUrl(
          photoKey(gallery.id, "thumb", gallery.cover_filename)
        ).catch(() => null)
      : null;

  // Look tab (2026-11-28): a film looping at the top, the client's logo.
  const heroItem = skin.design.heroFilm ? items.find((i) => i.kind === "video" && i.filename === skin.design.heroFilm) : null;
  const heroFilm = heroItem ? { src: heroItem.webUrl, poster: heroItem.thumbUrl || null } : null;
  const brandLogo = skin.design.brandLogo ? await galleryBrand(db, gallery.client_id).then((b) => (b?.logoUrl ? { url: b.logoUrl, name: b.name } : null)) : null;

  return (
    <SharedAlbum
      skin={skin}
      gallery={gallery}
      token={token}
      canShare={canShare}
      eyebrow={gallery.event_date ? dateFmt(gallery.event_date) : "A Roth Media gallery"}
      items={items}
      coverUrl={coverUrl}
      zipUrl={zipUrl}
      lock={lock ? { amount: lock.amount, href: lock.href } : null}
      musicLink={musicLink}
      musicAsk={gallery.client_id && !lock ? { token } : null}
      guestLink={guestLink}
      videoPoster={videoPoster}
      reviewUrl={REVIEW_URL}
      onlineUntil={onlineUntilText(gallery)}
      heroFilm={heroFilm}
      brandLogo={brandLogo}
      layout={skin.design.layout}
      note={skin.design.note}
      claim={claim}
    >
      <GalleryBeacon galleryId={gallery.id} via="share" />
    </SharedAlbum>
  );
}
