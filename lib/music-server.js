// Music clearing, the server side (2026-12-13, Brandon: "it'd be wise for my
// clients to have a safelist section"). Two things live here:
//
// 1. Post links clients send him. A client with no Epidemic invite link still
//    gets the "Clear the music" card; its button sends the link of their post
//    to Brandon, who adds it to his Safelist himself. Each one is a
//    site_events row named "music_request" (no new table), ticked off with
//    data.done_at.
// 2. The reminder list on Today: links waiting to be cleared, film clients
//    with no invite link, and invite links about to run out (Epidemic invites
//    last 30 days; clients.inspo.music_at is when the link was saved).
import { cleanMusicLink } from "./music-link";
import { cleanSafelist, profileLabel } from "./safelist";
import { isNoEmail } from "./no-email";
import { ADMIN_EMAIL } from "./supabase-admin";

export const MUSIC_REQUEST = "music_request";
export const SAFELIST_URL = "https://www.epidemicsound.com/account/safelist";
export const INVITE_DAYS = 30;
const WARN_DAYS = 7;

// The link of a post: a real web address, nothing else.
export function cleanPostLink(v) {
  let s = String(v || "").trim();
  if (!s || s.length > 600 || /\s/.test(s)) return "";
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    if (!/^https?:$/.test(u.protocol) || !/\.[a-z]{2,}$/i.test(u.hostname)) return "";
    return u.toString();
  } catch {
    return "";
  }
}

// "facebook.com/…/videos/123" for a row: the site, then the start of the path.
export function shortLink(url) {
  try {
    const u = new URL(url);
    const rest = (u.pathname + u.search).replace(/\/$/, "");
    return u.hostname.replace(/^www\./, "") + (rest.length > 28 ? rest.slice(0, 28) + "…" : rest);
  } catch {
    return String(url || "").slice(0, 40);
  }
}

// ── One link for every client (2026-12-13) ──
// Brandon: "the best path that requires the least on our end". Epidemic's
// own API only clears videos for partner apps (Scale / Custom plans, YouTube
// videos only), so it is out. An invite link lets anyone clear a video with no
// sign-in, so ONE invite, pasted once on Today, gives every client the
// "Clear my video" button. A client's own link (Studio → their page) still
// wins when it is live. Any link older than 30 days counts as run out, and the
// card falls back to "Send Brandon my post link".
// Stored as the newest site_events row named "music_shared_link".
export const MUSIC_SHARED = "music_shared_link";

const endsOf = (at) => {
  const d = new Date(at || "");
  return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() + INVITE_DAYS * 86400000);
};
const dayWord = (d) => d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

export async function readSharedMusic(db, now = new Date()) {
  try {
    const { data } = await db.from("site_events").select("created_at, data").eq("name", MUSIC_SHARED).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const link = cleanMusicLink(data?.data?.link);
    if (!link) return { link: "", live: false, days: null, ends: "" };
    const ends = endsOf(data.data.at || data.created_at);
    const days = ends ? Math.ceil((ends.getTime() - now.getTime()) / 86400000) : null;
    return { link, live: days === null || days > 0, days, ends: ends ? dayWord(ends) : "" };
  } catch {
    return { link: "", live: false, days: null, ends: "" };
  }
}

// link "" removes it (the newest row wins, so a blank row switches it off).
export async function saveSharedMusic(db, link) {
  const { error } = await db.from("site_events").insert({ type: "event", name: MUSIC_SHARED, path: "/studio/music-link", data: link ? { link, at: new Date().toISOString() } : {} });
  if (error) throw new Error(error.message);
}

// The link a client's "Clear my video" button opens: their own while it is
// live, else the shared one while it is live, else "" (the card then asks
// them to send Brandon their post link).
export async function musicLinkFor(db, clientId, now = new Date(), { shared: useShared = true } = {}) {
  try {
    if (clientId) {
      const { data, error } = await db.from("clients").select("music:inspo->>music, music_at:inspo->>music_at").eq("id", clientId).maybeSingle();
      const own = error ? "" : cleanMusicLink(data?.music);
      const ends = own ? endsOf(data?.music_at) : null;
      if (own && (!ends || ends.getTime() > now.getTime())) return own;
    }
    if (!useShared) return "";
    const shared = await readSharedMusic(db, now);
    return shared.live ? shared.link : "";
  } catch {
    return "";
  }
}

// Lines for the morning email: links waiting on him, and the shared link
// when it has run out or has three days or fewer left.
export async function musicEmailLines(db, now = new Date()) {
  try {
    const b = await musicBoard(db, now);
    if (!b.ok) return [];
    const out = [];
    if (b.profiles?.length) out.push(`${b.profiles.length} client page${b.profiles.length === 1 ? "" : "s"} for your Safelist (one button each on Today): ${[...new Set(b.profiles.map((p) => p.name))].join(", ")}`);
    if (b.requests.length) out.push(`${b.requests.length} post link${b.requests.length === 1 ? "" : "s"} from clients to add to your Safelist: ${b.requests.map((r) => r.name).join(", ")}`);
    if (b.shared.link && !b.shared.live) out.push(`The clearing link for all clients ran out ${b.shared.ends}. Paste a new one (Epidemic: Safelist, Invites, Create invite link, Copy link).`);
    else if (b.shared.live && b.shared.days !== null && b.shared.days <= 3) out.push(`The clearing link for all clients runs out ${b.shared.ends}. Paste a new one before then.`);
    return out.length ? [...out, "Open Today: https://rothmediaco.com/portal/admin/today"] : [];
  } catch {
    return [];
  }
}

export async function musicBoard(db, now = new Date()) {
  const shared = await readSharedMusic(db, now);
  const [reqRes, vidRes] = await Promise.all([
    db.from("site_events").select("id, created_at, data").eq("name", MUSIC_REQUEST).order("created_at", { ascending: false }).limit(200),
    db.from("media").select("gallery_id").eq("kind", "video").limit(5000),
  ]);
  if (reqRes.error || vidRes.error) return { ok: false, shared, requests: [], noLink: [], expiring: [] };

  const open = (reqRes.data || []).filter((r) => r.data?.url && !r.data?.done_at);
  const galleryIds = [...new Set((vidRes.data || []).map((m) => m.gallery_id))];
  const { data: gals } = galleryIds.length ? await db.from("galleries").select("id, client_id").in("id", galleryIds) : { data: [] };
  const filmClients = new Set((gals || []).map((g) => g.client_id).filter(Boolean));
  const ids = [...new Set([...filmClients, ...open.map((r) => r.data.client_id).filter(Boolean)])];
  const { data: clients } = ids.length ? await db.from("clients").select("id, name, email, inspo").in("id", ids) : { data: [] };
  const byId = new Map((clients || []).map((c) => [c.id, c]));
  const nameOf = (c) => String(c?.name || "").trim() || (c && !isNoEmail(c.email) ? c.email : "") || "A client";

  const requests = open.map((r) => ({
    id: r.id,
    at: r.created_at,
    clientId: r.data.client_id || "",
    name: nameOf(byId.get(r.data.client_id)),
    url: r.data.url,
    short: shortLink(r.data.url),
  }));

  const noLink = [];
  const expiring = [];
  for (const id of filmClients) {
    const c = byId.get(id);
    if (!c || String(c.email || "").toLowerCase() === ADMIN_EMAIL) continue;
    const music = cleanMusicLink(c.inspo?.music);
    if (shared.live) continue; // the shared link covers everyone: no per-client nagging
    if (!music) { noLink.push({ id, name: nameOf(c) }); continue; }
    const at = new Date(c.inspo?.music_at || "");
    if (Number.isNaN(at.getTime())) continue; // saved before dates were kept: unknown
    const ends = new Date(at.getTime() + INVITE_DAYS * 86400000);
    const days = Math.ceil((ends.getTime() - now.getTime()) / 86400000);
    if (days <= WARN_DAYS) expiring.push({ id, name: nameOf(c), days, ends: ends.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }) });
  }
  noLink.sort((a, b) => a.name.localeCompare(b.name));
  expiring.sort((a, b) => a.days - b.days);
  const profiles = await profilesToAdd(db, nameOf);
  return { ok: true, shared: { link: shared.link ? "on" : "", live: shared.live, days: shared.days, ends: shared.ends }, requests, noLink, expiring, profiles };
}

// Client profiles on a client's Epidemic safe list (lib/safelist.js) that are
// not ticked "On Epidemic" yet, across every client, oldest first.
async function profilesToAdd(db, nameOf) {
  try {
    const { data, error } = await db.from("clients").select("id, name, email, inspo").not("inspo->safelist", "is", null).limit(500);
    if (error) return [];
    const out = [];
    for (const c of data || []) {
      for (const p of cleanSafelist(c.inspo?.safelist)) {
        if (!p.on_at) out.push({ clientId: c.id, name: nameOf(c), url: p.url, platform: p.platform, label: profileLabel(p.url), at: p.at });
      }
    }
    return out.sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(0, 100);
  } catch {
    return [];
  }
}

// Tick one profile as added on Epidemic (Today → Music to clear), or untick it.
export async function markProfile(db, clientId, url, undo = false) {
  const { data, error } = await db.from("clients").select("inspo").eq("id", clientId).maybeSingle();
  if (error) throw new Error(error.message);
  const inspo = data?.inspo && typeof data.inspo === "object" ? data.inspo : {};
  const list = cleanSafelist(inspo.safelist);
  const hit = list.find((p) => p.url === url);
  if (!hit) throw new Error("That profile is not on their list any more");
  if (undo) delete hit.on_at; else hit.on_at = new Date().toISOString();
  const { error: upErr } = await db.from("clients").update({ inspo: { ...inspo, safelist: list } }).eq("id", clientId);
  if (upErr) throw new Error(upErr.message);
}
