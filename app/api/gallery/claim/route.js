import { NextResponse } from "next/server";
import { supabaseAdmin, adminConfigured, ADMIN_EMAIL } from "../../../../lib/supabase-admin";
import { resolveShareToken } from "../../../../lib/share-aliases";
import { isNoEmail } from "../../../../lib/no-email";
import { claimMatches } from "../../../../lib/gallery-claim";
import { resendConfigured, sendEmail } from "../../../../lib/resend";

export const dynamic = "force-dynamic";

// A client claims a gallery from the claim link Brandon sent them
// (lib/gallery-claim.js). Their email goes onto their roster row in place of
// the "no email yet" stand-in, so the gallery is theirs when they set up a
// login. Nothing is emailed to the client from here: the page then offers
// "Set up my login", which is the normal first-time sign-in. Brandon gets a
// short note that it happened.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const bad = (error, status = 422) => NextResponse.json({ error }, { status });
const GONE = "This link has already been used. Ask Brandon to add you to the gallery.";

export async function POST(request) {
  if (!adminConfigured) return bad("Not set up yet", 503);
  const body = await request.json().catch(() => ({}));
  const token = resolveShareToken(String(body.token || ""));
  const email = String(body.email || "").trim().toLowerCase();
  const name = String(body.name || "").trim().slice(0, 80);
  if (!/^[0-9a-f-]{36}$/.test(token)) return bad("That link doesn't look right", 404);
  if (!EMAIL_RE.test(email) || email.length > 200 || isNoEmail(email) || email === ADMIN_EMAIL) return bad("That email doesn't look right");

  const db = supabaseAdmin();
  const { data: g } = await db.from("galleries").select("id, title, client_id, clients!client_id(id, name, email)").eq("share_token", token).maybeSingle();
  if (!g) return bad("That link doesn't look right", 404);
  const owner = g.clients;
  if (!owner || !isNoEmail(owner.email)) return bad(GONE, 409);
  if (!claimMatches(body.code, g.id, owner.email)) return bad("That link doesn't look right", 403);

  const old = owner.email.toLowerCase();
  try {
    const { data: taken } = await db.from("clients").select("id").eq("email", email).maybeSingle();
    if (taken && taken.id !== owner.id) {
      // They already have an account under this email: their galleries move to it.
      const { error } = await db.from("galleries").update({ client_id: taken.id }).eq("client_id", owner.id);
      if (error) throw new Error(error.message);
    } else {
      const patch = { email };
      if (name && !String(owner.name || "").trim()) patch.name = name;
      const { error } = await db.from("clients").update(patch).eq("id", owner.id);
      if (error) throw new Error(error.message);
    }
    // Same carry-over as adding an email in the Command Center: their call
    // sheets, inquiries and shoots follow them to the real address.
    await db.from("submissions").update({ email }).eq("email", old);
    await db.from("shoots").update({ client_email: email }).eq("client_email", old);
    await db.from("agreements").update({ client_email: email }).eq("client_email", old);
  } catch (err) {
    return bad(err?.message || "Couldn't save that. Please try again.", 500);
  }

  const who = String(owner.name || "").trim() || name || email;
  // History, and a note to Brandon. Neither may fail the claim.
  try {
    await db.from("site_events").insert({ type: "event", name: "gallery_claimed", path: `/g/${token}`, data: { gallery_id: g.id, title: g.title, email, name: who } });
  } catch {}
  try {
    // example.com / .org / .net are reserved test addresses: no note for those.
    if (resendConfigured && !/@example\.(com|org|net)$/.test(email)) {
      await sendEmail({
        to: ADMIN_EMAIL,
        subject: `${who} claimed "${g.title}"`,
        text: `${who} opened the claim link for "${g.title}" and added their email: ${email}\n\nThe gallery is now under that email. If that's the wrong person, change the owner in the gallery's Manage panel:\nhttps://rothmediaco.com/portal/admin/gallery/${g.id}`,
      });
    }
  } catch {}

  return NextResponse.json({ ok: true, setup: `/portal?email=${encodeURIComponent(email)}&setup=1&next=${encodeURIComponent(`/portal/gallery/${g.id}`)}` });
}
