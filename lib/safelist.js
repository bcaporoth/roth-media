// Epidemic Sound safe list, per client (2026-12-16, Brandon: "a place inside
// of the Studio for myself where I can put in my clients' Epidemic Sound safe
// list and copy-paste links. When I get their profile, I can just put it into
// an area that gets put into the Epidemic Sound safe list").
//
// Studio only: the client never sees this. On a client's page (Galleries tab,
// under the music clearing link) Brandon pastes each profile they post from:
// YouTube channel, Instagram, TikTok, Facebook page and so on. Each one gets a
// Copy button, there is a Copy all, and he ticks "On Epidemic" once he has
// added it on Epidemic's Safelist page. Today → Music to clear lists the
// profiles not ticked yet, across every client.
//
// Epidemic has no public API for adding channels to a Safelist (its API only
// clears single videos for partner apps), so this list is the hand-off: copy
// here, paste there.
//
// Stored in clients.inspo.safelist (no new column, same as the music link and
// website): [{ url, platform, at, on_at?, by? }]. at = when it was saved here,
// on_at = when he ticked it as added on Epidemic, by = "client" when the
// client pasted it themselves on their portal home (components/ProfilesAsk.js).
//
// 2026-12-16, Brandon: "make it brutally easy for me". Clients paste their own
// profiles; his whole job is one button (copies the link AND opens Epidemic's
// Safelist page), paste, then one big check.
export const SAFELIST_URL = "https://www.epidemicsound.com/account/safelist";
export const SAFELIST_MAX = 40;

const PLATFORMS = [
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.watch)$/, "Facebook"],
  [/(^|\.)(x\.com|twitter\.com)$/, "X"],
  [/(^|\.)twitch\.tv$/, "Twitch"],
  [/(^|\.)linkedin\.com$/, "LinkedIn"],
  [/(^|\.)vimeo\.com$/, "Vimeo"],
  [/(^|\.)snapchat\.com$/, "Snapchat"],
  [/(^|\.)pinterest\.[a-z.]+$/, "Pinterest"],
];

export function platformOf(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    for (const [re, name] of PLATFORMS) if (re.test(host)) return name;
    // Anything else is a website: Epidemic safelists websites too (2026-12-17,
    // Brandon: "we also need to put their website").
    return "Website";
  } catch {
    return "Website";
  }
}

// A profile address, tidied: https:// added to a bare "instagram.com/joes",
// share junk (?igsh=…, ?si=…, utm_…) and the trailing slash dropped, so the
// same profile pasted twice is caught. Anything that is not a web address is
// refused, so a link here can never run script.
export function cleanProfileLink(v) {
  let s = String(v || "").trim();
  if (!s || s.length > 500 || /\s/.test(s)) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s.replace(/^\/+/, "")}`;
  let u;
  try { u = new URL(s); } catch { return ""; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "";
  if (!/\.[a-z]{2,}$/i.test(u.hostname) || u.username || u.password) return "";
  u.protocol = "https:";
  u.hash = "";
  for (const k of [...u.searchParams.keys()]) {
    if (/^(utm_|igsh|igshid|si|feature|mibextid|_t|_r|ref|fbclid|is_from_webapp|sender_device)/i.test(k)) u.searchParams.delete(k);
  }
  u.hostname = u.hostname.toLowerCase().replace(/^(m|mobile)\./, "www.");
  return u.href.replace(/\/(?=$|\?)/, "").slice(0, 500);
}

// "instagram.com/joesbakery" for a row.
export function profileLabel(url) {
  return String(url || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

const okDate = (v) => {
  const d = new Date(v || "");
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
};

// The list as it is saved: clean addresses only, no repeats, newest last.
export function cleanSafelist(list) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const url = cleanProfileLink(raw?.url);
    if (!url || seen.has(url.toLowerCase())) continue;
    seen.add(url.toLowerCase());
    const row = { url, platform: platformOf(url), at: okDate(raw?.at) || new Date().toISOString() };
    const on = okDate(raw?.on_at);
    if (on) row.on_at = on;
    if (raw?.by === "client") row.by = "client";
    out.push(row);
    if (out.length >= SAFELIST_MAX) break;
  }
  return out;
}
