import "../../theme/misc.css";
import { redirect } from "next/navigation";
import PortalNav from "../../../components/PortalNav";
import { PortalFrame, MenuSection } from "../../../components/PortalViews";
import PortalTop from "../../../components/PortalTop";
import { portalWho } from "../../../lib/portal-who";

import { createSupabaseServer, portalConfigured } from "../../../lib/supabase";
import { adminConfigured, supabaseAdmin, ADMIN_EMAIL } from "../../../lib/supabase-admin";
import { emailHasBrand } from "../../../lib/brand-server";
import { welcomeOf } from "../../../lib/intake";
import { getQuoteSettings } from "../../../lib/quotes-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shop", robots: { index: false } };

// The client's Shop. Since 2026-11-30 it is the tappable Services & prices
// list for everyone (Brandon: "push that in place of the current one", then
// "change it for wedding and portrait clients too"):
//   - a business client is sent to their home's Services & prices tab;
//   - a wedding or portrait client gets the same list here, opened on
//     Weddings (or Portraits, when that is all they asked about).
// Buttons at the top of the list switch between Business, Weddings,
// Portraits and Everything.
// The list is an estimate only; "Get a quote for this list" opens their chat.
// The old cart Shop (components/ShopBoard.js, lib/shop.js, /api/portal/cart)
// is no longer shown; the files stay so it can come back, and /pay/cart
// links Brandon sends still work.
export default async function ShopPage() {
  if (!portalConfigured) redirect("/portal");
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/portal?next=/portal/shop");
  const email = user.email.toLowerCase();
  let hasBrand = false; let subs = []; let menu = null;
  if (adminConfigured) {
    const db = supabaseAdmin();
    [hasBrand, { data: subs }, menu] = await Promise.all([
      email === ADMIN_EMAIL ? false : emailHasBrand(db, email),
      db.from("submissions").select("id, kind, created_at, updated_at, fields, utm").in("kind", ["welcome", "intake"]).eq("email", email).order("created_at", { ascending: false }).limit(20),
      getQuoteSettings(db).then((q) => ({ rate: q.rate, blocks: q.blocks }), () => null),
    ]);
  }
  if (hasBrand) redirect("/portal?tab=menu");
  // Portraits lead only when that is all they asked about; weddings lead otherwise.
  const services = welcomeOf(subs || [])?.services || [];
  const portraitsOnly = services.length > 0 && !services.includes("wedding") && services.some((s) => s === "engagement" || s === "family");
  const lead = portraitsOnly ? "family" : "wedding";
  const who = adminConfigured ? await portalWho(supabaseAdmin(), email) : { kick: "Client portal", title: "Hi, there." };
  const nav = <PortalNav email={user.email} isAdmin={email === ADMIN_EMAIL} active="shop" />;

  return (
    <PortalFrame nav={nav} className="pt-brief pt-pricelist mx-page">
      <PortalTop who={who} page="Shop" />
      <MenuSection menu={menu} lead={lead} preview={email === ADMIN_EMAIL} />
    </PortalFrame>
  );
}
