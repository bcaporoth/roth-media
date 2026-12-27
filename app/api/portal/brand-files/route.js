import { NextResponse } from "next/server";
import { createSupabaseServer, portalConfigured } from "../../../../lib/supabase";
import { adminConfigured, supabaseAdmin } from "../../../../lib/supabase-admin";
import { brandAction } from "../../../../lib/brand-server";
import { saveBrandNote } from "../../../../lib/brand-files";

export const dynamic = "force-dynamic";
const bad = (error, status = 422) => NextResponse.json({ error }, { status });

// Logo & brand files (lib/brand-files.js): the signed-in client uploads and
// removes their own logo and brand files, and saves their colors/fonts note.
// Their client row is found by the session's email, so they only ever reach
// their own files. Unlike /api/portal/brand, no brand palette is needed.
const FILE_ACTIONS = ["sign", "done", "remove"];
const FILE_KINDS = ["logo", "other"];

export async function POST(request) {
  if (!portalConfigured || !adminConfigured) return bad("Not set up", 503);
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return bad("Sign in first", 401);
  const email = user.email.toLowerCase();

  const db = supabaseAdmin();
  const { data: client } = await db.from("clients").select("id").eq("email", email).maybeSingle();
  if (!client) return bad("No client account for this email", 404);

  const body = await request.json().catch(() => ({}));
  try {
    if (body.action === "note") {
      const note = await saveBrandNote(db, email, body.note);
      return NextResponse.json({ ok: true, note });
    }
    if (!FILE_ACTIONS.includes(body.action)) return bad("Unknown action", 400);
    if (body.action !== "remove" && !FILE_KINDS.includes(body.kind)) return bad("Unknown file type");
    const r = await brandAction(db, client.id, body, "client");
    return NextResponse.json(r, { status: r.status || 200 });
  } catch (err) {
    return bad(err.message || "Something went wrong", 500);
  }
}
