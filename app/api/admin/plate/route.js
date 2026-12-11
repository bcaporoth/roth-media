import { NextResponse } from "next/server";
import { isAdminRequest } from "../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { changePlate } from "../../../../lib/plate-server";

export const dynamic = "force-dynamic";

// Studio → My plate: add / edit / remove / done a typed-in project, and move
// any project's work day. Brandon only.
export async function POST(req) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  try {
    await changePlate(supabaseAdmin(), body || {});
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message || "That did not save" }, { status: 422 });
  }
}
