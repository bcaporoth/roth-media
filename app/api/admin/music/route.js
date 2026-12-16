import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { isAdminRequest } from "../../../../lib/admin-guard";
import { MUSIC_REQUEST, readSharedMusic, saveSharedMusic, markProfile } from "../../../../lib/music-server";
import { cleanMusicLink } from "../../../../lib/music-link";

export const dynamic = "force-dynamic";

// Today → "Music to clear": tick a client's post link off once it is on the
// Safelist (or untick it): { id, undo? }. Or save the shared link: { shared }.
export async function POST(request) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const db0 = supabaseAdmin();
  // { shared: "<invite link>" | "" }: the one clearing link every client uses.
  if (body.shared !== undefined) {
    const typed = String(body.shared || "").trim();
    const link = cleanMusicLink(typed);
    if (typed && !link) return NextResponse.json({ error: "That is not an Epidemic Sound invite link. In Epidemic: Safelist, Invites, Create invite link, Copy link." }, { status: 422 });
    try { await saveSharedMusic(db0, link); } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
    const now = await readSharedMusic(db0);
    return NextResponse.json({ ok: true, shared: { link: now.link ? "on" : "", live: now.live, days: now.days, ends: now.ends } });
  }
  // { clientId, profile, undo? }: a client's safe list profile is on Epidemic now (lib/safelist.js).
  if (body.profile !== undefined) {
    if (!body.clientId || !body.profile) return NextResponse.json({ error: "Bad request" }, { status: 422 });
    try { await markProfile(db0, body.clientId, String(body.profile), Boolean(body.undo)); } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
    return NextResponse.json({ ok: true });
  }
  const id = body.id;
  if (!id) return NextResponse.json({ error: "Bad request" }, { status: 422 });
  const db = supabaseAdmin();
  const { data: row } = await db.from("site_events").select("id, data").eq("id", id).eq("name", MUSIC_REQUEST).maybeSingle();
  if (!row) return NextResponse.json({ error: "That link is not on the list any more" }, { status: 404 });
  const data = { ...(row.data || {}) };
  if (body.undo) delete data.done_at; else data.done_at = new Date().toISOString();
  const { error } = await db.from("site_events").update({ data }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
