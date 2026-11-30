import "../../theme/misc.css";
import { redirect } from "next/navigation";
import PortalNav from "../../../components/PortalNav";
import { PortalFrame } from "../../../components/PortalViews";
import BookCall from "../../../components/BookCall";
import PortalTop from "../../../components/PortalTop";
import { portalWho } from "../../../lib/portal-who";

import { createSupabaseServer, portalConfigured } from "../../../lib/supabase";
import { adminConfigured, supabaseAdmin, ADMIN_EMAIL } from "../../../lib/supabase-admin";
import { emailHasBrand } from "../../../lib/brand-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Book a call", robots: { index: false } };

// Book a call, inside the portal (2026-11-30). It took the calendar's place
// in the client menu: Brandon doesn't want a calendar for clients, but he
// does want them to be able to schedule a call. Same Calendly picker as the
// public /call page, with their name and email already filled in.
export default async function PortalCallPage() {
  if (!portalConfigured) redirect("/portal");
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/portal?next=/portal/call");
  const email = user.email.toLowerCase();
  if (email === ADMIN_EMAIL) redirect("/portal/admin/inbox");
  let client = null; let hasBrand = false;
  if (adminConfigured) {
    const db = supabaseAdmin();
    [{ data: client }, hasBrand] = await Promise.all([
      db.from("clients").select("id, name").eq("email", email).maybeSingle(),
      emailHasBrand(db, email),
    ]);
  }
  const who = adminConfigured ? await portalWho(supabaseAdmin(), email) : { kick: "Client portal", title: "Hi, there." };
  const nav = <PortalNav email={user.email} active="call" brand={hasBrand} />;
  return (
    <PortalFrame nav={nav} className="pt-brief pt-chat mx-page">
      <PortalTop who={who} page="Book a call" lede={<>Pick a time that works for you. It goes straight onto Brandon&apos;s calendar, and you get a confirmation by email.</>} />
      <section className="cx-section cx-section--tight">
        <div className="cx-wrap pt-chat-wrap">
          <BookCall name={client?.name || ""} email={user.email} from="portal" dark />
        </div>
      </section>
    </PortalFrame>
  );
}
