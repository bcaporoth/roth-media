// Brandon's default gallery look (2026-11-29, Look tab → "Save as my default
// look"). Every new gallery starts with it: fonts, mood, color and layout.
// Stored as append-only site_events rows (newest wins), the same way the
// nurture words are kept, so no database change was needed.
import { resolveDesign, DESIGN_ACCENTS } from "./design";

const NAME = "gallery_default_look";

// Only the parts that make sense for every gallery. A color taken from one
// gallery's cover or one client's brand, a film, a logo and a note all
// belong to a single gallery, so they are left out.
export function lookPart(raw) {
  const d = resolveDesign(raw);
  return {
    font: d.font,
    mode: d.mode,
    accent: DESIGN_ACCENTS[d.accent] ? d.accent : "clay",
    layout: d.layout,
  };
}

export async function readDefaultLook(db) {
  try {
    const { data } = await db.from("site_events").select("data").eq("name", NAME).order("created_at", { ascending: false }).limit(1).maybeSingle();
    return data?.data?.look ? lookPart(data.data.look) : null;
  } catch {
    return null;
  }
}

export async function saveDefaultLook(db, raw) {
  const look = lookPart(raw);
  const { error } = await db.from("site_events").insert({ type: "event", name: NAME, path: "/studio/default-look", data: { look } });
  if (error) throw new Error(error.message);
  return look;
}

// What a brand-new gallery's design column starts as (null = house look).
export async function newGalleryDesign(db) {
  const look = await readDefaultLook(db);
  return look ? resolveDesign(look) : null;
}
