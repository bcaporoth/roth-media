// Albums in a gallery are always newest shoot first (2026-12-03, Brandon:
// "newest on top"). An album's date is the one saved in
// galleries.design.albumDates (set when it's made, changeable in the Command
// Center); an album with no saved date uses the day its first file was
// uploaded. Files with no album go last (clients see them as "More").
// Order lives in media.position, so the client page needs no change: it
// groups by first appearance.

import { splitAlbum } from "./albums";
import { resolveDesign } from "./design";

const TZ = "America/New_York";
export const nyDay = (ts) => {
  const d = ts ? new Date(ts) : new Date();
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-CA", { timeZone: TZ });
};

// { "Album name": "YYYY-MM-DD" } for every album that has files or a saved date.
export function albumDates(rows, design) {
  const saved = resolveDesign(design).albumDates;
  const out = { ...saved };
  for (const r of rows || []) {
    const day = splitAlbum(r.section).day;
    if (!day || saved[day]) continue;
    const d = nyDay(r.created_at);
    if (d && (!out[day] || d < out[day])) out[day] = d;
  }
  return out;
}

// Renumbers media.position so albums run newest date first. Files keep their
// order inside an album; albums on the same date keep their current order.
export async function sortAlbumsByDate(db, galleryId, design) {
  const [{ data: rows, error }, g] = await Promise.all([
    db.from("media").select("id, position, section, created_at").eq("gallery_id", galleryId).order("position", { ascending: true }),
    design === undefined ? db.from("galleries").select("design").eq("id", galleryId).maybeSingle() : Promise.resolve({ data: { design } }),
  ]);
  if (error) throw new Error(error.message);
  const dates = albumDates(rows, g.data?.design);
  const groups = [];
  for (const r of rows || []) {
    const day = splitAlbum(r.section).day || "";
    let G = groups.find((x) => x.day === day);
    if (!G) groups.push((G = { day, at: groups.length, rows: [] }));
    G.rows.push(r);
  }
  groups.sort((a, b) => {
    if (!a.day !== !b.day) return a.day ? -1 : 1; // no album → last
    const da = dates[a.day] || "", dbb = dates[b.day] || "";
    if (da !== dbb) return da < dbb ? 1 : -1; // newer date first
    return a.at - b.at;
  });
  const changes = groups.flatMap((G) => G.rows).map((r, position) => ({ id: r.id, position, was: r.position })).filter((u) => u.position !== u.was);
  for (let i = 0; i < changes.length; i += 50) {
    const results = await Promise.all(changes.slice(i, i + 50).map((u) => db.from("media").update({ position: u.position }).eq("id", u.id)));
    const failed = results.find((r) => r.error);
    if (failed) throw new Error(failed.error.message);
  }
  return { moved: changes.length, dates };
}
