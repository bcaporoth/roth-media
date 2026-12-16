// Logo & brand files (2026-12-16, Brandon: "Ensure that there's a space for
// my clients to update logos and whatnot", and keep it brutally simple).
//
// Every signed-in client gets "Logo & files" in their menu (/portal/logo):
// upload a logo, drop any other brand files (fonts, brand guide, photos, a
// zip), and one optional box for colors and fonts. Brandon sees it all in a
// "Logo & brand files" box at the top of their page in Studio.
//
// The files are the same brand_assets rows the brand palette uses (kind
// "logo" or "other"), so a logo uploaded here is also the logo on their
// palette and their gallery. Unlike the palette, this page needs no palette
// opened first: brand_assets hangs off the client, not the palette, and no
// palette row is created (a palette would switch them to the business home).
//
// The colors/fonts note is one submissions row per client, kind
// "brand_note" (like Settings → Your addresses), kept out of the Inbox.

import { listAssets } from "./brand-server";

export const NOTE_KIND = "brand_note";
export const NOTE_MAX = 1000;

export const cleanNote = (v) => String(v || "").replace(/\r\n?/g, "\n").trim().slice(0, NOTE_MAX);

// What both the client page and Studio show. Logos first, then every other
// brand file (including any the brand palette collected: guide, mood board).
// Tolerant of brand.sql not having run: { ready: false }.
export async function loadBrandFiles(db, client) {
  let files = [];
  try {
    const { error } = await db.from("brand_assets").select("id").eq("client_id", client.id).limit(1);
    if (error) return { ready: false, logos: [], others: [], note: "" };
    files = await listAssets(db, client.id);
  } catch {
    return { ready: false, logos: [], others: [], note: "" };
  }
  let note = "";
  let noteAt = null;
  const email = String(client.email || "").toLowerCase();
  if (email) {
    const { data: row } = await db.from("submissions").select("utm, updated_at").eq("kind", NOTE_KIND).eq("email", email).limit(1).maybeSingle();
    note = cleanNote(row?.utm?.note);
    noteAt = note ? row?.updated_at || null : null;
  }
  return {
    ready: true,
    logos: files.filter((f) => f.kind === "logo"),
    others: files.filter((f) => f.kind !== "logo"),
    note,
    noteAt,
  };
}

export async function saveBrandNote(db, email, value) {
  const note = cleanNote(value);
  const { data: cur } = await db.from("submissions").select("id").eq("kind", NOTE_KIND).eq("email", email).limit(1).maybeSingle();
  const row = { kind: NOTE_KIND, email, utm: { note }, fields: [["Colors and fonts", note]], subject: `Brand colors and fonts — ${email}`, summary: note.slice(0, 140), updated_at: new Date().toISOString() };
  const q = cur ? db.from("submissions").update(row).eq("id", cur.id) : db.from("submissions").insert({ ...row, status: "archived", source_path: "/portal/logo" });
  const { error } = await q;
  if (error) throw new Error(error.message);
  return note;
}
