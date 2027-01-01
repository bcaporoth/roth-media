import { redirect, notFound } from "next/navigation";
import { PHONE_SAVE_MAX } from "../../../../lib/phone-save";
import { galleryLock, lockProps } from "../../../../lib/gallery-lock";
import GalleryBeacon from "../../../../components/GalleryBeacon";
import { PortalPremiere } from "../../../../components/PortalViews";
import { designSkin, resolveDesign, saveNameFor } from "../../../../lib/design";
import { adminConfigured, supabaseAdmin, ADMIN_EMAIL } from "../../../../lib/supabase-admin";
import { createSupabaseServer, portalConfigured } from "../../../../lib/supabase";
import { r2Configured, signedUrl, photoKey, getDims, keyExists, keySize } from "../../../../lib/r2";
import { guestLinkForGallery } from "../../../../lib/guest";
import { emailHasBrand, galleryBrand } from "../../../../lib/brand-server";
import { onlineUntilText } from "../../../../lib/gallery-access";
import { musicLinkFor } from "../../../../lib/music-server";
import { reviewsForClient } from "../../../../lib/video-review";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const base = { title: "Your Gallery", robots: { index: false } };
  try {
    const { id } = await params;
    if (!portalConfigured) return base;
    const supabase = await createSupabaseServer();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const db =
      user?.email?.toLowerCase() === ADMIN_EMAIL && adminConfigured
        ? supabaseAdmin()
        : supabase;
    const { data: g } = await db
      .from("galleries")
      .select("title")
      .eq("id", id)
      .maybeSingle();
    return g ? { ...base, title: g.title } : base;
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

export default async function GalleryPage({ params, searchParams }) {
  const { id } = await params;
  // An album link keeps its album through sign-in (see lib/albums.js albumPath).
  const albumQ = String((await searchParams)?.album || "");
  const albumNext = /^[a-z0-9-]{1,200}$/.test(albumQ) ? `/a/${albumQ}` : "";
  if (!portalConfigured || !r2Configured) redirect("/portal");

  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/portal?next=${encodeURIComponent(`/portal/gallery/${id}${albumNext}`)}`);

  // Clients stay behind RLS (their own galleries only); the studio admin
  // can open any gallery via the service client.
  const isAdmin = user.email?.toLowerCase() === ADMIN_EMAIL;
  const db = isAdmin && adminConfigured ? supabaseAdmin() : supabase;
  const { data: gallery } = await db
    .from("galleries")
    .select("id, client_id, title, event_date, cover_filename, zip_key, share_token, design, ready_sent_at, created_at")
    .eq("id", id)
    .maybeSingle();
  if (!gallery) notFound();

  // `section` arrives with supabase/sections.sql — fall back to a flat
  // album until that migration has run.
  let { data: media, error: mediaError } = await db
    .from("media")
    .select("id, filename, kind, section")
    .eq("gallery_id", gallery.id)
    .order("position", { ascending: true });
  if (mediaError) {
    ({ data: media } = await db
      .from("media")
      .select("id, filename, kind")
      .eq("gallery_id", gallery.id)
      .order("position", { ascending: true }));
  }

  // Derived sizes (web/thumb + video posters) are always stored as .jpg;
  // originals keep their exact filename.
  const jpgName = (f) => f.replace(/\.[^.]+$/, "") + ".jpg";

  const lock = adminConfigured ? await galleryLock(supabaseAdmin(), gallery) : null;
  const dims = await getDims(gallery.id);
  const names = resolveDesign(gallery.design).names; // names Brandon gave single photos/films
  const reviews = await reviewsForClient(adminConfigured ? supabaseAdmin() : db, gallery); // videos up for their review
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
      const [thumbUrl, webUrl, downloadUrl, big, reviewUrl] = await Promise.all([
        thumbOk ? signedUrl(thumb).catch(() => null) : Promise.resolve(null),
        signedUrl(web),
        // Locked (lib/gallery-lock.js): no original-file link leaves the server.
        lock ? Promise.resolve(null) : signedUrl(photoKey(gallery.id, "orig", m.filename), {
          download: saveNameFor(m.filename, names[m.filename]),
        }),
        // Too big for a phone to save with the others (components/PortalGallery.js).
        m.kind === "video" && !lock ? keySize(web).then((n) => n > PHONE_SAVE_MAX) : false,
        // An iPhone .mov only plays in Chrome when it is labelled mp4.
        reviews[m.id] ? signedUrl(web, { contentType: "video/mp4" }) : null,
      ]);
      const [w, h] = dims[m.filename] || [];
      return { id: m.id, review: reviews[m.id] || null, reviewUrl, filename: m.filename, name: names[m.filename] || null, saveName: saveNameFor(m.filename, names[m.filename]), kind: m.kind, section: m.section || null, thumbUrl, webUrl, downloadUrl, big, w: w || null, h: h || null };
    })
  );

  const coverUrl = gallery.cover_filename
    ? await signedUrl(photoKey(gallery.id, "web", gallery.cover_filename)).catch(
        () => null
      )
    : null;

  // Small version of the cover under the full one: paints first, and stays
  // if the web-size file is missing (film posters only exist as thumbs).
  const coverThumbUrl = gallery.cover_filename
    ? await signedUrl(
        photoKey(gallery.id, "thumb", gallery.cover_filename)
      ).catch(() => null)
    : null;

  const zipUrl = gallery.zip_key && !lock
    ? await signedUrl(gallery.zip_key, {
        download: `${gallery.title.replace(/[^\w\s-]/g, "")}.zip`,
      }).catch(() => null)
    : null;

  // Film-only galleries: the chosen cover doubles as the film's poster,
  // so "Set cover" updates the tile below the hero too.
  const allVideos = items.length > 0 && items.every((i) => i.kind === "video");
  const videoPoster =
    allVideos && gallery.cover_filename
      ? await signedUrl(
          photoKey(gallery.id, "thumb", gallery.cover_filename)
        ).catch(() => null)
      : null;

  // The album's saved design (font pairing, mood, accent) follows it here,
  // so the signed-in view matches the public share page.
  const skin = designSkin(gallery.design);

  // guest_events is service-role only — clients read it through the admin client.
  const [guestLink, hasBrand] = adminConfigured
    ? await Promise.all([guestLinkForGallery(supabaseAdmin(), gallery.id), isAdmin ? false : emailHasBrand(supabaseAdmin(), user.email)])
    : [null, false];

  // Look tab (2026-11-28): a film looping at the top, the client's logo.
  const heroItem = skin.design.heroFilm ? items.find((i) => i.kind === "video" && i.filename === skin.design.heroFilm) : null;
  const heroFilm = heroItem ? { src: heroItem.webUrl, poster: heroItem.thumbUrl || null } : null;
  const brandLogo = skin.design.brandLogo && adminConfigured ? await galleryBrand(supabaseAdmin(), gallery.client_id).then((b) => (b?.logoUrl ? { url: b.logoUrl, name: b.name } : null)) : null;

  // Their Epidemic Sound invite link (lib/music-link.js): a gallery with a
  // video shows the same "Clear my video" card as their home, right where
  // they save the file they are about to post.
  let musicLink = "";
  if (adminConfigured && gallery.client_id && items.some((i) => i.kind === "video")) {
    musicLink = await musicLinkFor(supabaseAdmin(), gallery.client_id);
  }

  return (
    <PortalPremiere
      musicLink={musicLink}
      skin={skin}
      email={user.email}
      isAdmin={isAdmin}
      gallery={gallery}
      eyebrow={gallery.event_date ? dateFmt(gallery.event_date) : "Your gallery"}
      items={items}
      coverUrl={coverUrl}
      coverThumbUrl={coverThumbUrl}
      zipUrl={zipUrl}
      lock={lockProps(lock)}
      videoPoster={videoPoster}
      guestLink={guestLink}
      hasBrand={hasBrand}
      onlineUntil={onlineUntilText(gallery)}
      heroFilm={heroFilm}
      brandLogo={brandLogo}
      layout={skin.design.layout}
      note={skin.design.note}
    >
      <GalleryBeacon galleryId={gallery.id} via="portal" />
    </PortalPremiere>
  );
}
