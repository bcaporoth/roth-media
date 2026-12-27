import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { isAdminRequest } from "../../../../lib/admin-guard";
import { WEBSITE_REQUEST } from "../../../../lib/website-requests";

export const dynamic = "force-dynamic";

// Today → "Website changes": tick a request off, or put it back: { id, undo? }.
// The client sees "Done" on their own page. Nothing is emailed to them.
export async function POST(request) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  if (!body.id) return NextResponse.json({ error: "Bad request" }, { status: 422 });
  const db = supabaseAdmin();
  const { data: row } = await db.from("site_events").select("id, data").eq("id", body.id).eq("name", WEBSITE_REQUEST).maybeSingle();
  if (!row) return NextResponse.json({ error: "That request is not on the list any more" }, { status: 404 });
  const data = { ...(row.data || {}) };
  if (body.undo) delete data.done_at; else data.done_at = new Date().toISOString();
  const { error } = await db.from("site_events").update({ data }).eq("id", row.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
