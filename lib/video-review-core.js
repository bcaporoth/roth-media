// Video feedback (2026-12-31, Brandon: "easy feedback submission on certain
// videos… I'm able to see all of the adjustments on a gallery as well as on
// the individual video"). This file is the part both the browser and the
// server use; lib/video-review.js talks to the database.
//
// Brandon's side lives on the gallery: galleries.design.review =
//   { "<media id>": { on, v, told, prev, at } }
//     on    up for review: the client sees "Request a change" / "Approve as is"
//     v     which version is up (1, then +1 every time he uploads a new one)
//     told  the last version the client was emailed about
//     prev  the file the current version replaced (kept one version back)
//     at    when the current version was uploaded (versions after the first)
// What people say about it lives in site_events (see lib/video-review.js).
// Keyed by media id, not filename, so a new version keeps its history.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const NOTE_MAX = 1000;
export const NOTES_PER_SEND = 40;

export function cleanReview(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, r] of Object.entries(raw).slice(0, 1000)) {
    if (!UUID.test(id) || !r || typeof r !== "object") continue;
    const v = Math.max(1, Math.min(99, Math.round(Number(r.v)) || 1));
    out[id] = { on: r.on === true, v, told: Math.max(0, Math.min(v, Math.round(Number(r.told)) || 0)), prev: r.prev ? String(r.prev).slice(0, 200) : null, ...(!Number.isNaN(Date.parse(r.at)) ? { at: new Date(r.at).toISOString() } : {}) };
  }
  return out;
}

// 74.6 → "1:14"
export function clock(t) {
  const s = Math.max(0, Math.floor(Number(t) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

const dayWord = (iso) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

// One note, the way both screens show it. t null = about the whole video.
export const noteView = (r) => ({
  id: r.id,
  t: typeof r.data.t === "number" ? r.data.t : null,
  text: r.data.text,
  v: r.data.v || 1,
  by: r.data.by || "",
  sent: dayWord(r.created_at),
  done: Boolean(r.data.done_at),
});

const inOrder = (a, b) => (a.t ?? -1) - (b.t ?? -1) || a.id - b.id;

// Where one video stands. rows = its site_events, in any order.
//   waiting   the client hasn't answered about the version that's up
//   changes   they asked for changes on it
//   approved  they approved it (a change asked for after that wins)
export function reviewState(entry, rows = []) {
  const v = entry?.v || 1;
  const notes = rows.filter((r) => r.data?.kind === "note" && r.data.text);
  const last = rows.filter((r) => (r.data?.v || 1) === v && (r.data?.kind === "note" || r.data?.kind === "approve")).sort((a, b) => b.id - a.id)[0];
  const status = !last ? "waiting" : last.data.kind === "approve" ? "approved" : "changes";
  const views = notes.map(noteView).sort(inOrder);
  return {
    v,
    status,
    approvedBy: status === "approved" ? last.data.by || "" : "",
    approvedOn: status === "approved" ? dayWord(last.created_at) : "",
    notes: views,
    open: views.filter((n) => !n.done).length,
  };
}

export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// The name people see for a video: Brandon's name for it, else the file's.
export const filmName = (filename, name) => name || String(filename || "").replace(/\.[^.]+$/, "");
// "Reel.mov" → "Reel-v2.mp4" for the second version of it.
export function versionName(filename, v, newFile) {
  const stem = String(filename).replace(/\.[^.]+$/, "").replace(/-v\d+$/, "");
  const ext = (String(newFile).match(/\.[A-Za-z0-9]{1,5}$/) || [".mp4"])[0];
  return `${stem}-v${v}${ext}`;
}

// Where a video stands, in the client's words.
export function reviewWords(s) {
  if (s.status === "approved") return "Approved ✓";
  if (s.status === "changes") return s.open ? `${plural(s.open, "change")} sent` : "Being worked on";
  return s.v > 1 ? "New version" : "Ready to watch";
}
