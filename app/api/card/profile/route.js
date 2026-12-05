import { NextResponse } from "next/server";
import { supabaseAdmin, adminConfigured, ADMIN_EMAIL } from "../../../../lib/supabase-admin";
import { resendConfigured, sendEmail } from "../../../../lib/resend";
import { LEAD_ALERT_TO, leadAlertEmail } from "../../../../lib/studio-emails";
import { sendSetupCode } from "../../../../lib/setup-code";
import { ensureBrand } from "../../../../lib/brand-server";
import { isNoEmail } from "../../../../lib/no-email";
import { clip } from "../../../../lib/visitor";

export const dynamic = "force-dynamic";
const bad = (error, status = 422) => NextResponse.json({ error }, { status });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// /card/profile → "Create my profile" (2026-12-05, Brandon: after the scan
// "they can input their information and create their own client profile").
//
// The card page is open to anyone, unlike the walk-in QR (which carries a
// key), so this is stricter than /api/walkin:
//   - it never signs anybody in. The sign-in code is emailed, so typing
//     someone else's email never opens their account.
//   - an email already on the roster is left exactly as it is.
//   - the answer is the same either way, so the page can't be used to find
//     out who is a client.
export async function POST(request) {
  if (!adminConfigured) return bad("This isn't switched on yet. Text Brandon at 845-549-4425.", 503);
  const b = await request.json().catch(() => ({}));
  if (b.website) return bad("Bad request", 400);

  const name = clip(b.name, 120).trim();
  const business = clip(b.business, 160).trim();
  const phone = clip(b.phone, 40).trim();
  const email = String(b.email || "").trim().toLowerCase();
  if (!name) return bad("Add your name");
  if (!EMAIL_RE.test(email) || isNoEmail(email) || email === ADMIN_EMAIL) return bad("Add your email. It is how you sign in.");
  // ".invalid" can never receive mail (test addresses): make the record, send nothing.
  const quiet = email.endsWith(".invalid");

  const db = supabaseAdmin();
  try {
    let { data: client } = await db.from("clients").select("id, name, email").eq("email", email).maybeSingle();
    if (!client) {
      const ins = await db.from("clients").insert({ email, name, ...(phone ? { phone } : {}) }).select("id, name, email").single();
      if (ins.error) throw new Error(ins.error.message);
      client = ins.data;
      // A business gets the business home, named for the business.
      if (business) await ensureBrand(db, { id: client.id, name: business, email, phone }).catch(() => {});

      const fields = [["name", name], ["business", business], ["email", email], ["phone", phone]].filter(([, v]) => v);
      const subject = `New profile — ${name}${business ? ` · ${business}` : ""}`;
      const summary = "Scanned your card and made their own profile";
      const { error } = await db.from("submissions").insert({
        kind: "card", status: "new", name, email, ...(phone ? { phone } : {}),
        subject, summary, fields, source_path: "/card/profile",
        utm: { source: "card-profile", ...(business ? { type: "business", business } : {}) },
      });
      if (error) throw new Error(error.message);
      if (resendConfigured && !quiet) {
        try { await sendEmail({ to: LEAD_ALERT_TO, ...leadAlertEmail({ kind: "card", name, email, phone, subject, summary: `${summary}. They are in Clients now.`, fields }) }); } catch {}
      }
    }

    if (!resendConfigured || quiet) return NextResponse.json({ ok: true, signin: true });
    try {
      await sendSetupCode(db, { email, name: client.name || name, next: "/portal" });
      return NextResponse.json({ ok: true, sent: true });
    } catch {
      // The profile is made either way; they can ask for a code on the sign-in page.
      return NextResponse.json({ ok: true, signin: true });
    }
  } catch (err) {
    return bad(err?.message || "That didn't work. Text Brandon at 845-549-4425.", 500);
  }
}
