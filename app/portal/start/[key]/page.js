import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalLobby } from "../../../../components/PortalViews";
import PortalStart from "../../../../components/PortalStart";
import { adminConfigured, supabaseAdmin } from "../../../../lib/supabase-admin";
import { createSupabaseServer } from "../../../../lib/supabase";
import { readInvite, safeNext } from "../../../../lib/portal-invite";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your page", robots: { index: false, follow: false } };

// The invite link Brandon sends from a client's page ("Send them their page",
// lib/portal-invite.js): one screen, choose a password, land on your page.
export default async function StartPage({ params, searchParams }) {
  const { key } = await params;
  // ?next=/portal/days/<id>: the page this link was sent for (their scripts).
  const next = safeNext((await searchParams)?.next);
  const r = adminConfigured ? await readInvite(supabaseAdmin(), decodeURIComponent(key || "")).catch(() => ({ why: "bad" })) : { why: "bad" };

  if (!r.user) {
    return (
      <PortalLobby
        title={r.why === "used" ? "You already have a password." : r.why === "old" ? "This link ran out." : "This link does not work."}
        lede={r.why === "used" ? "Sign in with your email and the password you chose." : "Ask Brandon for a new one, or sign in if you already have a password."}
      >
        <Link href={next ? `/portal?next=${encodeURIComponent(next)}` : "/portal"} className="cx-btn cx-btn--light cx-btn--lg">Go to sign in</Link>
      </PortalLobby>
    );
  }

  // Already signed in as this person on this device → straight to their page.
  const supabase = await createSupabaseServer();
  const { data: { user: me } } = await supabase.auth.getUser();
  if (me && me.id === r.user.id && r.user.user_metadata?.password_set) redirect(next || "/portal");

  const { data: c } = await supabaseAdmin().from("clients").select("name").ilike("email", r.user.email).maybeSingle();
  const first = String(c?.name || "").trim().split(/\s+/)[0];
  return (
    <PortalLobby
      title={first ? `Hi, ${first}.` : "Welcome."}
      lede={next.startsWith("/portal/days/") ? "Choose a password and your scripts open." : "Choose a password and your page opens. Your galleries, forms and payments are all in one place."}
    >
      <PortalStart k={decodeURIComponent(key)} email={r.user.email} next={next} />
    </PortalLobby>
  );
}
