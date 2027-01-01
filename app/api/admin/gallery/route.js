import { NextResponse } from "next/server";
import { galleryLock } from "../../../../lib/gallery-lock";
import { SaleError, clearSale, readSale, setSale } from "../../../../lib/gallery-sale";
import {
  PutObjectCommand,
  S3Client,
  ListObjectsV2Command,
  DeleteObjectsCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  ListPartsCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createSupabaseServer, portalConfigured } from "../../../../lib/supabase";
import { adminConfigured, supabaseAdmin, ADMIN_EMAIL } from "../../../../lib/supabase-admin";
import { R2_BUCKET, r2Configured, photoKey, signedUrl, getDims, putDims, keyExists } from "../../../../lib/r2";
import { resendConfigured } from "../../../../lib/resend";
import { resolveDesign, cleanName, pickAccent } from "../../../../lib/design";
import { dominantColors } from "../../../../lib/brand-color";
import { galleryBrand } from "../../../../lib/brand-server";
import { readDefaultLook, saveDefaultLook, newGalleryDesign } from "../../../../lib/default-look";
import sharp from "sharp";
import { setOwner, sendAccessInvite } from "../../../../lib/album-access";
import { SECTION_MAX, cleanPart, splitAlbum, joinAlbum } from "../../../../lib/albums";
import { sortAlbumsByDate, albumDates, nyDay } from "../../../../lib/album-order";
import { sendReady, readyRecipients } from "../../../../lib/ready-send";
import { markNotes, reviewRows, reviewState } from "../../../../lib/video-review";
import {
  isUuid,
  galleryPrefix,
  keyInGallery,
  normConfirm,
  planFinalize,
  planRemoval,
} from "../../../../lib/gallery-admin";

export const dynamic = "force-dynamic";

let s3;
function r2() {
  if (!s3) {
    s3 = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3;
}

// Delete R2 objects, but ONLY keys inside this one gallery's own prefix.
// Anything else in the list is refused before a single delete goes out.
async function deleteGalleryKeys(galleryId, keys) {
  const prefix = galleryPrefix(galleryId); // throws on a bad id
  if (!prefix || !prefix.endsWith(`${galleryId}/`)) throw new Error("Bad gallery prefix");
  const list = [...new Set(keys)];
  if (list.some((k) => !keyInGallery(galleryId, k)))
    throw new Error("Refusing to delete a file outside this gallery");
  let deleted = 0;
  for (let i = 0; i < list.length; i += 1000) {
    const batch = list.slice(i, i + 1000);
    const res = await r2().send(
      new DeleteObjectsCommand({
        Bucket: R2_BUCKET,
        Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
      })
    );
    if (res.Errors && res.Errors.length)
      throw new Error(`Storage refused ${res.Errors.length} delete(s) — nothing else was changed`);
    deleted += batch.length;
  }
  return deleted;
}

// Every object under one gallery's prefix (paged).
async function listGalleryKeys(galleryId) {
  const prefix = galleryPrefix(galleryId);
  if (!prefix || !prefix.endsWith(`${galleryId}/`)) throw new Error("Bad gallery prefix");
  const keys = [];
  let token;
  do {
    const res = await r2().send(
      new ListObjectsV2Command({ Bucket: R2_BUCKET, Prefix: prefix, ContinuationToken: token })
    );
    for (const o of res.Contents || []) keys.push(o.Key);
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

async function requireAdmin() {
  if (!portalConfigured || !adminConfigured || !r2Configured) return null;
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.email?.toLowerCase() !== ADMIN_EMAIL) return null;
  return user;
}

// Admin gallery API: create / sign-uploads / finalize, gated to the owner.
export async function POST(request) {
  const user = await requireAdmin();
  if (!user) return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const db = supabaseAdmin();

  if (body.action === "create") {
    const email = String(body.clientEmail || "").trim().toLowerCase();
    const title = String(body.title || "").trim();
    if (!email || !title)
      return NextResponse.json({ error: "Client email and title are required" }, { status: 422 });

    let { data: client } = await db
      .from("clients").select("id").eq("email", email).maybeSingle();
    if (!client) {
      const name = String(body.clientName || "").trim() ||
        email.split("@")[0].replace(/[._]/g, " ");
      ({ data: client } = await db
        .from("clients").insert({ email, name }).select("id").single());
    }
    const { data: gallery, error } = await db
      .from("galleries")
      .insert({
        client_id: client.id,
        title,
        event_date: body.eventDate || null,
        // starts with Brandon's default look, when he has saved one
        ...(await newGalleryDesign(db).then((d) => (d ? { design: d } : {}))),
      })
      .select("id, share_token")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ galleryId: gallery.id, shareToken: gallery.share_token });
  }

  // Everything the "Edit album" panel needs: owner + extra people.
  if (body.action === "detail") {
    const { galleryId } = body;
    if (!galleryId) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data: g } = await db.from("galleries").select("id, title, event_date, client_id, design, clients!client_id(name, email)").eq("id", galleryId).maybeSingle();
    if (!g) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    const locked = Boolean(await galleryLock(db, g)); // the ready email then says saving unlocks when paid
    let members = [];
    try {
      const { data } = await db.from("gallery_members").select("client_id, clients(id, name, email)").eq("gallery_id", galleryId);
      members = (data || []).map((m) => ({ id: m.client_id, name: m.clients?.name || "", email: m.clients?.email || "" }));
    } catch {}
    return NextResponse.json({ gallery: { id: g.id, title: g.title, event_date: g.event_date, ownerName: g.clients?.name || "", ownerEmail: g.clients?.email || "" }, members, locked });
  }

  // "It's ready": email the owner and everyone with access. Each person's
  // button lands on the gallery — through sign-in if they have a login,
  // through one-time-code setup if they don't. Records ready_sent_at
  // (supabase/ready.sql); without that column the send still goes out.
  // The sending itself lives in lib/ready-send.js, shared with the cron.
  if (body.action === "send-ready") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const r = await sendReady(db, galleryId, body.note, body.album && typeof body.album === "object" ? body.album : null);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status || 500 });
    return NextResponse.json(r);
  }

  // "Send it later": pick the moment, write the line now, the cron sends it
  // then (supabase/ready-later.sql). Setting it again replaces the old one.
  if (body.action === "schedule-ready") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const at = new Date(String(body.at || ""));
    if (Number.isNaN(at.getTime())) return NextResponse.json({ error: "Pick a date and time" }, { status: 422 });
    if (at.getTime() < Date.now() + 60_000) return NextResponse.json({ error: "That time has already passed — pick one at least a minute out, or use It's ready to send now." }, { status: 422 });
    if (at.getTime() > Date.now() + 366 * 86400000) return NextResponse.json({ error: "That's more than a year out" }, { status: 422 });
    if (!resendConfigured) return NextResponse.json({ error: "Email isn't set up on this server (RESEND_API_KEY)." }, { status: 500 });
    const { recipients } = await readyRecipients(db, galleryId);
    if (!recipients.length) return NextResponse.json({ error: "Nobody on this gallery has an email yet — add one under Edit first." }, { status: 422 });
    const note = String(body.note || "").trim().slice(0, 600);
    const { error } = await db.from("galleries").update({ ready_scheduled_at: at.toISOString(), ready_scheduled_note: note || null }).eq("id", galleryId);
    if (error) {
      if (/ready_scheduled/.test(error.message)) return NextResponse.json({ error: "Run supabase/ready-later.sql once in the Supabase SQL editor, then this works.", needsSql: true }, { status: 409 });
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, scheduledAt: at.toISOString(), note, recipients: recipients.length });
  }

  if (body.action === "cancel-ready") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { error } = await db.from("galleries").update({ ready_scheduled_at: null, ready_scheduled_note: null }).eq("id", galleryId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // Edit title / date / owner. A new owner email is added to the roster.
  if (body.action === "update") {
    const { galleryId } = body;
    if (!galleryId) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const patch = {};
    if (body.title !== undefined) {
      const title = String(body.title || "").trim().slice(0, 120);
      if (!title) return NextResponse.json({ error: "Give the gallery a title" }, { status: 422 });
      patch.title = title;
    }
    if (body.eventDate !== undefined) {
      const d = String(body.eventDate || "");
      if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return NextResponse.json({ error: "Bad date" }, { status: 422 });
      patch.event_date = d || null;
    }
    // Changing the owner moves the album to that person and emails them an
    // access invite (the one automated client email Brandon approved).
    let owner = null;
    if (body.ownerEmail !== undefined) {
      try {
        owner = await setOwner(db, { galleryId, email: body.ownerEmail, name: body.ownerName });
      } catch (err) {
        return NextResponse.json({ error: err.message }, { status: /doesn't look right|not found/i.test(err.message) ? 422 : 500 });
      }
      if (owner.changed) patch.client_id = owner.clientId;
    }
    if (Object.keys(patch).length) {
      const { error } = await db.from("galleries").update(patch).eq("id", galleryId);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
    const invite = owner?.changed
      ? await sendAccessInvite({ email: owner.client.email || body.ownerEmail, name: owner.client.name, gallery: { ...owner.gallery, title: patch.title || owner.gallery.title } })
      : null;
    return NextResponse.json({ ok: true, invite });
  }

  // After delivery: stamp "rebook nudge sent" (Brandon
  // sent the message himself from his own phone or mail; this just records it).
  if (body.action === "mark") {
    const { galleryId } = body;
    const col = body.field === "rebook" ? "rebook_nudged_at" : null;
    if (!isUuid(galleryId) || !col) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const at = body.undo ? null : new Date().toISOString();
    const { error } = await db.from("galleries").update({ [col]: at }).eq("id", galleryId);
    if (error) return NextResponse.json({ error: /column/i.test(error.message) ? "Run supabase/after-delivery.sql once in the Supabase SQL editor first." : error.message }, { status: 500 });
    return NextResponse.json({ ok: true, at });
  }

  // Roster for the uploader's client picker — every client ever added.
  if (body.action === "clients") {
    const { data, error } = await db
      .from("clients")
      .select("id, email, name")
      .order("name", { ascending: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ clients: data || [] });
  }

  if (body.action === "sign") {
    const { galleryId, files } = body;
    if (!galleryId || !Array.isArray(files) || files.length === 0 || files.length > 60)
      return NextResponse.json({ error: "Bad sign request" }, { status: 422 });
    if (
      !isUuid(galleryId) ||
      files.some(
        (f) => !["orig", "web", "thumb"].includes(f?.size) || !String(f?.filename || "").trim()
      )
    )
      return NextResponse.json({ error: "Bad sign request" }, { status: 422 });
    const urls = await Promise.all(
      files.map(async ({ size, filename, contentType }) => {
        const safe = String(filename).replace(/[^\w.\- ]/g, "_").replace(/\.{2,}/g, "."); // "Co..mp4" → "Co.mp4": ".." is refused by keyInGallery
        const key = photoKey(galleryId, size, safe);
        const url = await getSignedUrl(
          r2(),
          new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, ContentType: contentType }),
          { expiresIn: 3600 }
        );
        return { filename: safe, size, url };
      })
    );
    return NextResponse.json({ urls });
  }

  // Filenames already in an album — the uploader uses these so files added
  // later never reuse (and overwrite) a name that's already there.
  if (body.action === "media-names") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data, error } = await db.from("media").select("filename").eq("gallery_id", galleryId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ filenames: (data || []).map((m) => m.filename) });
  }

  // Finalize is safe to call twice and safe on an album that already has
  // media: rows already there (same filename) are skipped and new ones land
  // after the current last position. That covers a retried finalize, a
  // resumed upload, and "Add files" on an existing album.
  // Albums always run newest shoot first (lib/album-order.js). Best-effort:
  // a failed re-sort never fails the change that triggered it.
  const resort = async (galleryId) => { try { await sortAlbumsByDate(db, galleryId); } catch {} };

  if (body.action === "finalize") {
    const { galleryId, media, coverFilename } = body;
    if (!isUuid(galleryId) || !Array.isArray(media))
      return NextResponse.json({ error: "Bad finalize request" }, { status: 422 });
    const { data: gallery } = await db.from("galleries").select("*").eq("id", galleryId).maybeSingle();
    if (!gallery) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });

    const readExisting = () =>
      db.from("media").select("filename, position").eq("gallery_id", galleryId);
    const insertPlan = async (existing) => {
      const plan = planFinalize(galleryId, existing, media);
      if (plan.rows.length === 0) return { plan, error: null };
      let { error } = await db.from("media").insert(plan.rows);
      // media.section doesn't exist until supabase/sections.sql has run —
      // land the album flat rather than failing the whole upload.
      if (error && plan.hasSections && /section/i.test(error.message)) {
        ({ error } = await db
          .from("media")
          .insert(plan.rows.map(({ section, ...row }) => row)));
      }
      return { plan, error };
    };

    const first = await readExisting();
    if (first.error) return NextResponse.json({ error: first.error.message }, { status: 500 });
    const hadMedia = (first.data || []).length > 0;
    let { plan, error } = await insertPlan(first.data);
    // Two finalizes racing (a retry while the first was still landing): once
    // supabase/studio-2.sql has added the unique index the second insert is
    // rejected — re-read and insert only what's genuinely missing.
    if (error && (error.code === "23505" || /duplicate key/i.test(error.message))) {
      const again = await readExisting();
      ({ plan, error } = await insertPlan(again.data));
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const { count } = await db
      .from("media")
      .select("id", { count: "exact", head: true })
      .eq("gallery_id", galleryId);
    const patch = {
      media_count: typeof count === "number" ? count : (first.data || []).length + plan.rows.length,
    };
    // Never replace a cover that's already set (a retry, or files added later).
    if (!gallery.cover_filename && coverFilename)
      patch.cover_filename = String(coverFilename).replace(/[^\w.\- ]/g, "_");
    await db.from("galleries").update(patch).eq("id", galleryId);

    // Photo dimensions → R2 sidecar, merged so resumed uploads accumulate.
    // Best-effort: a dims failure must never fail the finalize.
    try {
      const withDims = media.filter((m) => m.width > 0 && m.height > 0);
      if (withDims.length) {
        const dims = await getDims(galleryId);
        for (const m of withDims)
          dims[String(m.filename)] = [
            Math.round(m.width),
            Math.round(m.height),
          ];
        await putDims(galleryId, dims);
      }
    } catch {}
    if (plan.rows.length > 0) await resort(galleryId);
    return NextResponse.json({
      ok: true,
      added: plan.rows.length,
      count: patch.media_count,
      // An older "download everything" zip doesn't know about files added later.
      zipStale: Boolean(gallery.zip_key && hadMedia && plan.rows.length > 0),
    });
  }

  // Take one or more files out of an album: their rows, and their own
  // orig/web/thumb objects — nothing outside this gallery's prefix.
  if (body.action === "remove-media") {
    const { galleryId } = body;
    const filenames = Array.isArray(body.filenames) ? body.filenames.map(String) : [];
    if (!isUuid(galleryId) || filenames.length === 0 || filenames.length > 500)
      return NextResponse.json({ error: "Bad request" }, { status: 422 });
    if (normConfirm(body.confirm) !== "remove")
      return NextResponse.json({ error: "Type “remove” to confirm" }, { status: 422 });
    const { data: gallery } = await db.from("galleries").select("*").eq("id", galleryId).maybeSingle();
    if (!gallery) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    const { data: rows, error: rowsError } = await db
      .from("media")
      .select("id, filename, kind, position")
      .eq("gallery_id", galleryId)
      .order("position", { ascending: true });
    if (rowsError) return NextResponse.json({ error: rowsError.message }, { status: 500 });

    let plan;
    try {
      plan = planRemoval(galleryId, rows, filenames, gallery.cover_filename);
    } catch {
      return NextResponse.json({ error: "Bad request" }, { status: 422 });
    }
    if (plan.removed.length === 0)
      return NextResponse.json({ error: "Those files aren't in this gallery" }, { status: 404 });

    const keys = [...plan.keys];
    // The "download everything" zip still holds the removed files — it goes too.
    const zipCleared = Boolean(gallery.zip_key && keyInGallery(galleryId, gallery.zip_key));
    if (zipCleared) keys.push(gallery.zip_key);
    try {
      await deleteGalleryKeys(galleryId, keys);
    } catch (err) {
      return NextResponse.json({ error: err.message || "Storage delete failed" }, { status: 502 });
    }

    // Rows go by id, scoped to this gallery, in small batches (ids ride in the URL).
    const ids = plan.removed.map((r) => r.id);
    for (let i = 0; i < ids.length; i += 100) {
      const { error: delError } = await db
        .from("media")
        .delete()
        .eq("gallery_id", galleryId)
        .in("id", ids.slice(i, i + 100));
      if (delError) return NextResponse.json({ error: delError.message }, { status: 500 });
    }
    // Count what's really left rather than trusting arithmetic.
    const { count: left } = await db
      .from("media")
      .select("id", { count: "exact", head: true })
      .eq("gallery_id", galleryId);
    if (typeof left === "number") plan.remaining = left;

    const patch = { media_count: plan.remaining };
    if (plan.coverGone) patch.cover_filename = plan.nextCover;
    if (zipCleared) patch.zip_key = null;
    await db.from("galleries").update(patch).eq("id", galleryId);

    try {
      const dims = await getDims(galleryId);
      let touched = false;
      for (const f of plan.removedFilenames)
        if (f in dims) {
          delete dims[f];
          touched = true;
        }
      if (touched) await putDims(galleryId, dims);
    } catch {}

    return NextResponse.json({
      ok: true,
      removed: plan.removed.length,
      remaining: plan.remaining,
      cover: patch.cover_filename !== undefined ? patch.cover_filename : gallery.cover_filename,
      zipCleared,
    });
  }

  // A new version of a film (Feedback tab, 2026-12-31): the browser has already
  // uploaded it under its own name; this swaps it into the old one's place.
  // Same row, so it keeps its album, its name, its cover and its notes. The
  // file it replaces is kept until the version after that lands.
  if (body.action === "new-version") {
    const { galleryId, mediaId } = body;
    const filename = String(body.filename || "");
    if (!isUuid(galleryId) || !isUuid(mediaId) || !filename || filename.includes("/")) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const [{ data: gallery }, { data: rows, error: rowsError }] = await Promise.all([
      db.from("galleries").select("id, design, cover_filename, zip_key").eq("id", galleryId).maybeSingle(),
      db.from("media").select("id, filename, kind").eq("gallery_id", galleryId),
    ]);
    if (rowsError) return NextResponse.json({ error: rowsError.message }, { status: 500 });
    const row = (rows || []).find((r) => r.id === mediaId && r.kind === "video");
    if (!gallery || !row) return NextResponse.json({ error: "That video isn't in this gallery any more" }, { status: 404 });
    const old = row.filename;
    const design = resolveDesign(gallery.design);
    const entry = design.review[mediaId] || { on: true, v: 1, told: 0, prev: null };
    // A retry after the first try already landed.
    if (old === filename) return NextResponse.json({ ok: true, v: entry.v });
    if (rows.some((r) => r.filename === filename)) return NextResponse.json({ error: "That file name is already used in this gallery" }, { status: 409 });
    if (!keyInGallery(galleryId, photoKey(galleryId, "orig", filename)) || !(await keyExists(photoKey(galleryId, "orig", filename))))
      return NextResponse.json({ error: "The new file didn't arrive. Try the upload again." }, { status: 409 });

    const { data: swapped, error: swapError } = await db.from("media").update({ filename }).eq("id", mediaId).eq("gallery_id", galleryId).eq("filename", old).select("id");
    if (swapError || !swapped?.length) return NextResponse.json({ error: swapError?.message || "Someone just changed this video. Reload and try again." }, { status: 409 });

    // Everything that points at the old file now points at the new one.
    const jpg = (f) => f.replace(/\.[^.]+$/, "") + ".jpg";
    const hasPoster = await keyExists(photoKey(galleryId, "web", jpg(filename)));
    const names = { ...design.names };
    if (names[old]) { names[filename] = names[old]; delete names[old]; }
    const covers = Object.fromEntries(Object.entries(design.covers).map(([day, f]) => [day, f === old ? filename : f]));
    const heroFilm = design.heroFilm === old ? filename : design.heroFilm;
    const next = { ...entry, on: true, v: entry.v + 1, prev: old, at: new Date().toISOString() };
    const cover = gallery.cover_filename === jpg(old) && hasPoster ? jpg(filename) : gallery.cover_filename;
    // The "download everything" zip still holds the old version.
    const zipCleared = Boolean(gallery.zip_key && keyInGallery(galleryId, gallery.zip_key));
    const { error: saveError } = await db.from("galleries").update({
      design: resolveDesign({ ...design, names, covers, heroFilm, review: { ...design.review, [mediaId]: next } }),
      cover_filename: cover,
      ...(zipCleared ? { zip_key: null } : {}),
    }).eq("id", galleryId);
    if (saveError) {
      await db.from("media").update({ filename: old }).eq("id", mediaId); // put it back: half a swap would lose its name and notes
      return NextResponse.json({ error: saveError.message }, { status: 500 });
    }

    // Tidying up never fails the swap.
    let notesOff = true;
    try {
      if (body.fixed === true) {
        const mine = (await reviewRows(db, galleryId)).get(mediaId) || [];
        await markNotes(db, galleryId, mine.filter((r) => r.data.kind === "note" && !r.data.done_at).map((r) => r.id), true);
      }
    } catch { notesOff = false; }
    try {
      const gone = zipCleared ? [gallery.zip_key] : [];
      if (entry.prev && entry.prev !== filename && !rows.some((r) => r.filename === entry.prev)) {
        const keep = rows.map((r) => (r.id === mediaId ? { ...r, filename } : r));
        const plan = planRemoval(galleryId, [...keep, { id: "prev", filename: entry.prev, kind: "video" }], [entry.prev], null);
        gone.push(...plan.keys.filter((k) => !cover || !k.endsWith(`/${cover}`)));
      }
      if (gone.length) await deleteGalleryKeys(galleryId, gone);
    } catch {}
    return NextResponse.json({ ok: true, v: next.v, zipCleared, notesOff });
  }

  // Delete a whole album: every object under galleries/<this id>/ in R2, then
  // its rows. The typed title is checked here too, not just in the browser.
  if (body.action === "delete-gallery") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data: gallery } = await db
      .from("galleries")
      .select("id, title")
      .eq("id", galleryId)
      .maybeSingle();
    if (!gallery) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    if (!normConfirm(gallery.title) || normConfirm(body.confirmTitle) !== normConfirm(gallery.title))
      return NextResponse.json(
        { error: "Type the gallery's title exactly to delete it" },
        { status: 422 }
      );

    let files = 0;
    try {
      const keys = await listGalleryKeys(gallery.id);
      files = await deleteGalleryKeys(gallery.id, keys);
    } catch (err) {
      // Storage first, rows second: if storage fails the album is still
      // listed, so the delete can simply be tried again.
      return NextResponse.json(
        { error: `${err.message || "Storage delete failed"} — the gallery is still here, try again.` },
        { status: 502 }
      );
    }

    // Guest Reel events keep their uploads; they just stop pointing at a dead album.
    try { await db.from("guest_events").update({ gallery_id: null }).eq("gallery_id", gallery.id); } catch {}
    try { await db.from("gallery_members").delete().eq("gallery_id", gallery.id); } catch {}
    const { error: mediaError } = await db.from("media").delete().eq("gallery_id", gallery.id);
    if (mediaError) return NextResponse.json({ error: mediaError.message }, { status: 500 });
    const { error } = await db.from("galleries").delete().eq("id", gallery.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, files });
  }


  // Remove a gallery that never received any media (an upload that failed
  // outright), so a dead run doesn't leave a ghost card in the dashboard.
  if (body.action === "discard") {
    const { galleryId } = body;
    if (!galleryId) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { count } = await db
      .from("media")
      .select("id", { count: "exact", head: true })
      .eq("gallery_id", galleryId);
    if (count && count > 0)
      return NextResponse.json({ ok: false, reason: "gallery has media" });
    // Guest Reel events keep their uploads; they just stop pointing at a dead album.
    try { await db.from("guest_events").update({ gallery_id: null }).eq("gallery_id", galleryId); } catch {}
    try { await db.from("gallery_members").delete().eq("gallery_id", galleryId); } catch {}
    const { error } = await db.from("galleries").delete().eq("id", galleryId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "list-media") {
    const { galleryId } = body;
    if (!galleryId) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const jpgName = (f) => f.replace(/\.[^.]+$/, "") + ".jpg";
    const [{ data: gallery }, { data: media }] = await Promise.all([
      db.from("galleries").select("id, cover_filename, design").eq("id", galleryId).maybeSingle(),
      db.from("media").select("id, filename, kind, position, section, created_at").eq("gallery_id", galleryId)
        .order("position", { ascending: true }),
    ]);
    if (!gallery) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    const review = resolveDesign(gallery.design).review;
    const rows = Object.keys(review).length ? await reviewRows(db, galleryId).catch(() => new Map()) : new Map();
    const items = await Promise.all(
      (media || []).map(async (m) => ({
        id: m.id,
        // Video feedback (lib/video-review.js): the badge on the tile.
        review: review[m.id] ? { on: review[m.id].on, status: reviewState(review[m.id], rows.get(m.id)).status, open: reviewState(review[m.id], rows.get(m.id)).open } : null,
        filename: m.filename,
        kind: m.kind,
        album: m.section || null,
        coverName: jpgName(m.filename),
        thumbUrl: await signedUrl(photoKey(galleryId, "thumb", jpgName(m.filename))).catch(() => null),
        // Full-size look for the Studio viewer (2026-12-18, Brandon: name films
        // without leaving the edit page). Same files the client gallery plays.
        // iPhone .mov files are stored as video/quicktime, which Chrome won't
        // play from a link even though it decodes the same H.264/HEVC inside an
        // .mp4. Asking R2 to label the stream video/mp4 lets it play (2026-12-18).
        viewUrl: await signedUrl(
          m.kind === "video" ? photoKey(galleryId, "orig", m.filename) : photoKey(galleryId, "web", jpgName(m.filename)),
          m.kind === "video" ? { contentType: "video/mp4" } : undefined
        ).catch(() => null),
        // Same film with its real label, for "Open in a new tab" if it still won't play here.
        rawUrl: m.kind === "video" ? await signedUrl(photoKey(galleryId, "orig", m.filename)).catch(() => null) : null,
      }))
    );
    return NextResponse.json({ cover: gallery.cover_filename, dayCovers: resolveDesign(gallery.design).covers, folders: resolveDesign(gallery.design).folders, names: resolveDesign(gallery.design).names, albumDates: albumDates(media, gallery.design), items });
  }

  // Pick one day album's cover photo (or null to go back to its first photo).
  // Empty folders inside an album (2026-11-24): make one, or take one away.
  // Folders that hold photos come from media.section; these are the ones
  // waiting for their first photo. Renaming a folder keeps this list in step.
  // "+ Create a new album" (2026-12-03, Brandon: make the album first, then
  // folders inside it, then drop the day's photos in). An empty album is a key
  // in galleries.design.folders with an empty list; clients never see it.
  // Delete only works while the album holds no photos.
  if (body.action === "album-add" || body.action === "album-remove") {
    const { galleryId } = body;
    const day = cleanPart(body.day);
    if (!isUuid(galleryId) || !day) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data: g } = await db.from("galleries").select("design").eq("id", galleryId).maybeSingle();
    if (!g) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    const design = resolveDesign(g.design);
    const folders = { ...design.folders };
    const dates = { ...design.albumDates };
    if (body.action === "album-add") {
      if (!folders[day]) folders[day] = [];
      if (!dates[day]) dates[day] = nyDay(); // made today; changeable
    } else {
      const { data: rows, error: readError } = await db.from("media").select("section").eq("gallery_id", galleryId);
      if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
      if ((rows || []).some((r) => r.section && splitAlbum(r.section).day === day))
        return NextResponse.json({ error: "That album still has photos in it. Move or remove them first." }, { status: 409 });
      delete folders[day];
      delete dates[day];
    }
    const covers = { ...design.covers };
    if (body.action === "album-remove") delete covers[day];
    const clean = resolveDesign({ ...design, folders, covers, albumDates: dates });
    const { error } = await db.from("galleries").update({ design: clean }).eq("id", galleryId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, folders: clean.folders, albumDates: clean.albumDates });
  }

  // Change an album's shoot date (2026-12-03); albums re-sort newest first.
  if (body.action === "album-date") {
    const { galleryId } = body;
    const day = cleanPart(body.day);
    const date = String(body.date || "");
    if (!isUuid(galleryId) || !day || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data: g } = await db.from("galleries").select("design").eq("id", galleryId).maybeSingle();
    if (!g) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    const design = resolveDesign(g.design);
    const clean = resolveDesign({ ...design, albumDates: { ...design.albumDates, [day]: date } });
    const { error } = await db.from("galleries").update({ design: clean }).eq("id", galleryId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await resort(galleryId);
    return NextResponse.json({ ok: true, day, date });
  }

  if (body.action === "folder-add" || body.action === "folder-remove" || body.action === "folder-rename-saved") {
    const { galleryId } = body;
    const day = cleanPart(body.day);
    const folder = cleanPart(body.folder);
    if (!isUuid(galleryId) || !day || !folder) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data: g } = await db.from("galleries").select("design").eq("id", galleryId).maybeSingle();
    if (!g) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    const design = resolveDesign(g.design);
    const folders = { ...design.folders };
    const list = (folders[day] || []).filter((f) => f !== folder);
    if (body.action === "folder-add") list.push(folder);
    if (body.action === "folder-rename-saved") {
      const to = cleanPart(body.to);
      if (to && (design.folders[day] || []).includes(folder)) list.push(to);
    }
    // The album stays even when its last empty folder goes (2026-12-03).
    folders[day] = list;
    const clean = resolveDesign({ ...design, folders });
    const { error } = await db.from("galleries").update({ design: clean }).eq("id", galleryId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, folders: clean.folders });
  }

  // Give one photo or film a name people see (blank name = back to none).
  // Stored in galleries.design.names; the real filename never changes.
  if (body.action === "media-name") {
    const { galleryId } = body;
    const filename = String(body.filename || "");
    if (!isUuid(galleryId) || !filename) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const [{ data: g }, { data: m }] = await Promise.all([
      db.from("galleries").select("design").eq("id", galleryId).maybeSingle(),
      db.from("media").select("filename").eq("gallery_id", galleryId).eq("filename", filename).maybeSingle(),
    ]);
    if (!g) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    if (!m) return NextResponse.json({ error: "That file isn't in this gallery." }, { status: 404 });
    const design = resolveDesign(g.design);
    const names = { ...design.names };
    const name = cleanName(body.name);
    if (name) names[filename] = name;
    else delete names[filename];
    const clean = resolveDesign({ ...design, names });
    const { error } = await db.from("galleries").update({ design: clean }).eq("id", galleryId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, name: clean.names[filename] || null });
  }

  if (body.action === "set-day-cover") {
    const { galleryId } = body;
    const day = cleanPart(body.day);
    if (!isUuid(galleryId) || !day) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data: g } = await db.from("galleries").select("design").eq("id", galleryId).maybeSingle();
    if (!g) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    const design = resolveDesign(g.design);
    const covers = { ...design.covers };
    if (body.filename) covers[day] = String(body.filename);
    else delete covers[day];
    const clean = resolveDesign({ ...design, covers });
    const { error } = await db.from("galleries").update({ design: clean }).eq("id", galleryId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, dayCovers: clean.covers });
  }

  if (body.action === "set-cover") {
    const { galleryId, coverFilename } = body;
    if (!galleryId) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const safe = coverFilename ? String(coverFilename).replace(/[^\w.\- ]/g, "_") : null;
    const { error } = await db
      .from("galleries")
      .update({ cover_filename: safe })
      .eq("id", galleryId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, cover: safe });
  }

  // ── Albums ("sections" on media): name, rename, reorder ──
  // An album is just media.section; order is media.position (the client
  // gallery groups by first appearance). "" / null = no album.
  // Day albums + folders ride in the same column as "Day › Folder" (lib/albums.js).
  const albumName = (v) => {
    const s = String(v ?? "").trim().replace(/\s+/g, " ").slice(0, SECTION_MAX);
    return s || null;
  };

  // The albums in one gallery, in the order the client sees them (first
  // appearance), with counts. Cheap — no signed URLs — so the uploader can
  // offer "put these in …" without loading every thumbnail.
  if (body.action === "albums") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data, error } = await db
      .from("media")
      .select("section")
      .eq("gallery_id", galleryId)
      .order("position", { ascending: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const albums = [];
    let loose = 0;
    for (const r of data || []) {
      const name = albumName(r.section);
      if (!name) { loose += 1; continue; }
      let a = albums.find((x) => x.name === name);
      if (!a) albums.push((a = { name, count: 0 }));
      a.count += 1;
    }
    // Albums and folders made ahead of time (still empty) are offered too.
    const { data: gd } = await db.from("galleries").select("design").eq("id", galleryId).maybeSingle();
    for (const [day, list] of Object.entries(resolveDesign(gd?.design).folders)) {
      for (const name of [day, ...list.map((f) => joinAlbum(day, f))]) {
        if (name && !albums.some((x) => x.name === name)) albums.push({ name, count: 0 });
      }
    }
    return NextResponse.json({ albums, loose, total: (data || []).length });
  }

  // Put these files in an album (or in none).
  if (body.action === "album-assign") {
    const { galleryId } = body;
    const filenames = Array.isArray(body.filenames) ? body.filenames.map(String).slice(0, 1000) : [];
    if (!isUuid(galleryId) || filenames.length === 0)
      return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const album = albumName(body.album);
    const { error, count } = await db
      .from("media")
      .update({ section: album }, { count: "exact" })
      .eq("gallery_id", galleryId)
      .in("filename", filenames);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await resort(galleryId);
    return NextResponse.json({ ok: true, album, moved: count ?? filenames.length });
  }

  // Rename an album (from "" = name the files that have none).
  if (body.action === "album-rename") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const from = albumName(body.from);
    const to = albumName(body.to);
    if (from === to) return NextResponse.json({ ok: true, album: to, renamed: 0 });
    let q = db.from("media").update({ section: to }, { count: "exact" }).eq("gallery_id", galleryId);
    q = from === null ? q.is("section", null) : q.eq("section", from);
    const { error, count } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await resort(galleryId);
    return NextResponse.json({ ok: true, album: to, renamed: count ?? 0 });
  }

  // Rename a whole day album: the day itself and every "Day › Folder" under it.
  if (body.action === "day-rename") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const from = cleanPart(body.from);
    const to = cleanPart(body.to);
    if (!from || !to) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    if (from === to) return NextResponse.json({ ok: true, day: to, renamed: 0 });
    const { data: rows, error: readError } = await db.from("media").select("section").eq("gallery_id", galleryId);
    if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
    const sections = [...new Set((rows || []).map((r) => r.section).filter((s) => s && splitAlbum(s).day === from))];
    let renamed = 0;
    for (const s of sections) {
      const next = joinAlbum(to, splitAlbum(s).folder);
      const { error, count } = await db.from("media").update({ section: next }, { count: "exact" }).eq("gallery_id", galleryId).eq("section", s);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      renamed += count ?? 0;
    }
    // The day's chosen cover follows the new name.
    const { data: g } = await db.from("galleries").select("design").eq("id", galleryId).maybeSingle();
    const design = resolveDesign(g?.design);
    if (design.covers[from] || design.folders[from] || design.albumDates[from]) {
      const covers = { ...design.covers };
      if (covers[from]) { covers[to] = covers[from]; delete covers[from]; }
      const folders = { ...design.folders };
      if (folders[from]) { folders[to] = [...(folders[to] || []), ...folders[from]]; delete folders[from]; }
      const albumDates = { ...design.albumDates };
      if (albumDates[from]) { albumDates[to] = albumDates[to] || albumDates[from]; delete albumDates[from]; }
      await db.from("galleries").update({ design: resolveDesign({ ...design, covers, folders, albumDates }) }).eq("id", galleryId);
    }
    await resort(galleryId);
    return NextResponse.json({ ok: true, day: to, renamed });
  }

  // Reorder albums: order = album names first to last ("" for no album).
  // Files keep their order inside each album; positions are renumbered.
  if (body.action === "album-order") {
    const { galleryId } = body;
    const order = Array.isArray(body.order) ? body.order.map((v) => albumName(v) || "") : [];
    if (!isUuid(galleryId) || order.length === 0 || order.length > 200)
      return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data: rows, error: readError } = await db
      .from("media")
      .select("id, position, section")
      .eq("gallery_id", galleryId)
      .order("position", { ascending: true });
    if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
    const rank = (r) => {
      const i = order.indexOf(r.section || "");
      return i === -1 ? order.length : i; // albums not named in the order go last, in place
    };
    const sorted = (rows || []).map((r, i) => ({ ...r, i })).sort((a, b) => rank(a) - rank(b) || a.i - b.i);
    const changes = sorted.map((r, position) => ({ id: r.id, position })).filter((u, i) => sorted[i].position !== u.position);
    for (let i = 0; i < changes.length; i += 50) {
      const results = await Promise.all(
        changes.slice(i, i + 50).map((u) => db.from("media").update({ position: u.position }).eq("id", u.id))
      );
      const failed = results.find((r) => r.error);
      if (failed) return NextResponse.json({ error: failed.error.message }, { status: 500 });
    }
    await resort(galleryId);
    return NextResponse.json({ ok: true, moved: changes.length });
  }

  // What the Look tab's quick looks can offer (2026-11-28): colours pulled
  // from the cover photo, the client's brand colours + logo, and the films
  // that could play at the top. Read only.
  if (body.action === "design-ideas") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const [{ data: g }, { data: media }] = await Promise.all([
      db.from("galleries").select("id, client_id, cover_filename, design").eq("id", galleryId).maybeSingle(),
      db.from("media").select("filename, kind").eq("gallery_id", galleryId).order("position", { ascending: true }),
    ]);
    if (!g) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    const jpg = (f) => String(f).replace(/\.[^.]+$/, "") + ".jpg";
    const names = resolveDesign(g.design).names;
    const firstPhoto = (media || []).find((m) => m.kind === "photo");
    const coverName = g.cover_filename || (firstPhoto ? jpg(firstPhoto.filename) : null);
    let cover = null;
    if (coverName && r2Configured) {
      try {
        const res = await fetch(await signedUrl(photoKey(galleryId, "thumb", coverName)));
        if (res.ok) {
          const px = await sharp(Buffer.from(await res.arrayBuffer())).resize(48, 48, { fit: "cover" }).ensureAlpha().raw().toBuffer();
          const picked = pickAccent(dominantColors(px, { max: 12 }));
          if (picked.best) cover = picked;
        }
      } catch {}
    }
    const brandRaw = await galleryBrand(db, g.client_id);
    const brand = brandRaw ? { name: brandRaw.name, logoUrl: brandRaw.logoUrl, ...pickAccent(brandRaw.colors) } : null;
    const films = await Promise.all(
      (media || []).filter((m) => m.kind === "video").slice(0, 30).map(async (m) => ({
        filename: m.filename,
        name: names[m.filename] || m.filename.replace(/\.[^.]+$/, ""),
        thumbUrl: r2Configured ? await signedUrl(photoKey(galleryId, "thumb", jpg(m.filename))).catch(() => null) : null,
      }))
    );
    return NextResponse.json({ cover, brand, films });
  }

  // "Save as my default look" (2026-11-29): new galleries start with it.
  if (body.action === "get-default-look") {
    return NextResponse.json({ look: await readDefaultLook(db) });
  }
  if (body.action === "set-default-look") {
    try {
      return NextResponse.json({ ok: true, look: await saveDefaultLook(db, body.design) });
    } catch (e) {
      return NextResponse.json({ error: e.message }, { status: 500 });
    }
  }

  // Download lock switch on the gallery's Details tab. Off by default; on = lock while a bill is open.
  if (body.action === "set-lock") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data: g } = await db.from("galleries").select("id, client_id, design").eq("id", galleryId).maybeSingle();
    if (!g) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    if (typeof body.on === "boolean") {
      g.design = resolveDesign({ ...resolveDesign(g.design), lock: body.on ? "on" : null });
      const { error } = await db.from("galleries").update({ design: g.design }).eq("id", galleryId);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
    const lock = await galleryLock(db, g);
    return NextResponse.json({ ok: true, on: resolveDesign(g.design).lock === "on", locked: Boolean(lock), amount: lock?.amount || "" });
  }

  // A price on this gallery (lib/gallery-sale.js). With only a galleryId it reads
  // the price; items sets or changes it; off takes it away.
  if (body.action === "set-sale") {
    const { galleryId } = body;
    if (!isUuid(galleryId)) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    const { data: g } = await db.from("galleries").select("id, client_id, design").eq("id", galleryId).maybeSingle();
    if (!g) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
    try {
      if (body.off) g.design = await clearSale(db, g);
      else if (body.items) g.design = await setSale(db, g, body.items);
      return NextResponse.json({ ok: true, ...(await readSale(db, g)) });
    } catch (e) {
      if (e instanceof SaleError) return NextResponse.json({ error: e.message }, { status: 422 });
      throw e;
    }
  }

  if (body.action === "set-design") {
    const { galleryId, design } = body;
    if (!galleryId) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    // whitelists font/mode/accent; the day-album covers are kept as they are
    const { data: cur } = await db.from("galleries").select("design").eq("id", galleryId).maybeSingle();
    const clean = resolveDesign({ ...(design || {}), lock: resolveDesign(cur?.design).lock, sale: resolveDesign(cur?.design).sale, covers: resolveDesign(cur?.design).covers, folders: resolveDesign(cur?.design).folders, names: resolveDesign(cur?.design).names, albumDates: resolveDesign(cur?.design).albumDates, review: resolveDesign(cur?.design).review });
    const { error } = await db
      .from("galleries")
      .update({ design: clean })
      .eq("id", galleryId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, design: clean });
  }

  // ── Big films, in parts ─────────────────────────────────────────────
  // The browser calls mp-start, then mp-sign for per-part PUT URLs (100 at a
  // time), uploads the parts straight to R2, then mp-complete; mp-abort if it
  // gives up. Every key is checked against this gallery's own prefix, like
  // everything else here, so a bad id can never write outside the album.
  const mpBad = (msg = "Bad request", status = 422) => NextResponse.json({ error: msg }, { status });

  if (body.action === "mp-start") {
    const { galleryId } = body;
    const filename = String(body.filename || "").trim();
    if (!isUuid(galleryId) || !filename || filename.includes("/")) return mpBad();
    const safe = filename.replace(/[^\w.\- ]/g, "_").replace(/\.{2,}/g, "."); // "Co..mp4" → "Co.mp4": ".." is refused by keyInGallery (2026-12-13, the Gathered Home Co film)
    const key = photoKey(galleryId, "orig", safe);
    if (!keyInGallery(galleryId, key)) return mpBad();
    try {
      const out = await r2().send(
        new CreateMultipartUploadCommand({ Bucket: R2_BUCKET, Key: key, ContentType: String(body.contentType || "video/mp4") })
      );
      return NextResponse.json({ uploadId: out.UploadId, key, filename: safe });
    } catch (err) {
      return mpBad(err.message || "Storage refused the upload", 502);
    }
  }

  if (body.action === "mp-sign") {
    const { galleryId, key, uploadId } = body;
    const parts = (Array.isArray(body.parts) ? body.parts : [])
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 10000);
    if (!isUuid(galleryId) || !keyInGallery(galleryId, key) || !uploadId || !parts.length || parts.length > 100) return mpBad();
    const urls = await Promise.all(
      parts.map(async (part) => ({
        part,
        url: await getSignedUrl(
          r2(),
          new UploadPartCommand({ Bucket: R2_BUCKET, Key: key, UploadId: String(uploadId), PartNumber: part }),
          { expiresIn: 3600 }
        ),
      }))
    );
    return NextResponse.json({ urls });
  }

  if (body.action === "mp-complete") {
    const { galleryId, key, uploadId } = body;
    if (!isUuid(galleryId) || !keyInGallery(galleryId, key) || !uploadId) return mpBad();
    let parts = (Array.isArray(body.parts) ? body.parts : [])
      .map((p) => ({ PartNumber: Number(p?.PartNumber), ETag: String(p?.ETag || "").replace(/"/g, "") }))
      .filter((p) => Number.isInteger(p.PartNumber) && p.PartNumber >= 1);
    try {
      // If the browser couldn't read the ETags back (CORS), ask R2 what landed.
      if (!parts.length || parts.some((p) => !p.ETag)) {
        parts = [];
        let marker;
        do {
          const res = await r2().send(
            new ListPartsCommand({ Bucket: R2_BUCKET, Key: key, UploadId: String(uploadId), PartNumberMarker: marker })
          );
          for (const p of res.Parts || []) parts.push({ PartNumber: p.PartNumber, ETag: String(p.ETag || "").replace(/"/g, "") });
          marker = res.IsTruncated ? res.NextPartNumberMarker : undefined;
        } while (marker);
      }
      parts.sort((a, b) => a.PartNumber - b.PartNumber);
      if (!parts.length) return mpBad("No parts arrived — try the upload again");
      await r2().send(
        new CompleteMultipartUploadCommand({
          Bucket: R2_BUCKET,
          Key: key,
          UploadId: String(uploadId),
          MultipartUpload: { Parts: parts.map((p) => ({ PartNumber: p.PartNumber, ETag: `"${p.ETag}"` })) },
        })
      );
      return NextResponse.json({ ok: true, filename: key.split("/").pop(), parts: parts.length });
    } catch (err) {
      return mpBad(err.message || "Storage couldn't finish the upload", 502);
    }
  }

  if (body.action === "mp-abort") {
    const { galleryId, key, uploadId } = body;
    if (!isUuid(galleryId) || !keyInGallery(galleryId, key) || !uploadId) return mpBad();
    try {
      await r2().send(new AbortMultipartUploadCommand({ Bucket: R2_BUCKET, Key: key, UploadId: String(uploadId) }));
    } catch {}
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
