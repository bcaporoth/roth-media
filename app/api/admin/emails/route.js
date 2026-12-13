import { NextResponse } from "next/server";
import { isAdminRequest } from "../../../../lib/admin-guard";
import { getSent, listSent } from "../../../../lib/sent-emails";

export const dynamic = "force-dynamic";

// GET ?after=<id> → the next page of sent emails.  GET ?id=<id> → one email with its body.
export async function GET(request) {
  if (!(await isAdminRequest()))
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const url = new URL(request.url);
  try {
    const id = url.searchParams.get("id");
    if (id) return NextResponse.json({ email: await getSent(id) });
    return NextResponse.json(await listSent({ after: url.searchParams.get("after") || null }));
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 502 });
  }
}
