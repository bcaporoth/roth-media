import { NextResponse } from "next/server";
import { createSupabaseServer, portalConfigured } from "../../../../lib/supabase";
import { adminConfigured, supabaseAdmin } from "../../../../lib/supabase-admin";
import { cleanProfileLink, cleanSafelist, SAFELIST_MAX } from "../../../../lib/safelist";

export const dynamic = "force-dynamic";
const bad = (error, status = 422) => NextResponse.json({ error }, { status });

// The signed-in client adds the profiles they post from to Brandon's Epidemic
// safe list (lib/safelist.js, components/ProfilesAsk.js): { url } adds one (or
// several, split by spaces), { remove } takes off one they added that Brandon
// has not put on Epidemic yet. They show up on his Today page.
export async function POST(request) {
  if (!portalConfigured || !adminConfigured) return bad("Not set up", 503);
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return bad("Sign in first", 401);
  const body = await request.json().catch(() => ({}));
  const db = supabaseAdmin();
  const { data: c } = await db.from("clients").select("id, inspo").eq("email", user.email.toLowerCase()).maybeSingle();
  if (!c) return bad("Your account isn't linked to a client profile yet. Text Brandon at 845-549-4425.", 404);
  const inspo = c.inspo && typeof c.inspo === "object" ? c.inspo : {};
  let list = cleanSafelist(inspo.safelist);

  if (body.remove !== undefined) {
    const url = cleanProfileLink(body.remove);
    list = list.filter((p) => !(p.url === url && p.by === "client" && !p.on_at));
  } else {
    const parts = String(body.url || "").split(/[\s,]+/).filter(Boolean).slice(0, 10);
    if (!parts.length) return bad("Paste the link to your page first.");
    const urls = parts.map(cleanProfileLink);
    if (urls.some((u) => !u)) return bad("That doesn't look like a link. Open your page, tap Share, Copy link, and paste it here.");
    const have = new Set(list.map((p) => p.url.toLowerCase()));
    const fresh = [...new Set(urls)].filter((u) => !have.has(u.toLowerCase()));
    if (list.length + fresh.length > SAFELIST_MAX) return bad("That's the most we can hold. Text Brandon if you need more.");
    const at = new Date().toISOString();
    list = [...list, ...fresh.map((url) => ({ url, at, by: "client" }))];
  }
  list = cleanSafelist(list);
  const { error } = await db.from("clients").update({ inspo: { ...inspo, safelist: list } }).eq("id", c.id);
  if (error) return bad(error.message, 500);
  return NextResponse.json({ ok: true, profiles: list.map(({ url, platform, on_at, by }) => ({ url, platform, on: Boolean(on_at), mine: by === "client" })) });
}
