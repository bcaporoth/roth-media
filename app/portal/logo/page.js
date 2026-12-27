import "../../theme/brand.css";
import { redirect } from "next/navigation";
import PortalNav from "../../../components/PortalNav";
import PortalTop from "../../../components/PortalTop";
import { PortalFrame, PortalNotice } from "../../../components/PortalViews";
import BrandFiles from "../../../components/BrandFiles";
import { portalWho } from "../../../lib/portal-who";
import { createSupabaseServer, portalConfigured } from "../../../lib/supabase";
import { adminConfigured, supabaseAdmin, ADMIN_EMAIL } from "../../../lib/supabase-admin";
import { emailHasBrand } from "../../../lib/brand-server";
import { loadBrandFiles } from "../../../lib/brand-files";

export const dynamic = "force-dynamic";
export const metadata = { title: "Logo & brand files", robots: { index: false } };

// Logo & brand files (lib/brand-files.js, 2026-12-16): one simple page in
// every client's menu to upload and update their logo, drop other brand
// files, and note their colors and fonts. Open for every client, with no
// palette needed first. Brandon sees it all on their page in Studio.
export default async function LogoPage() {
  if (!portalConfigured) redirect("/portal");
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/portal?next=/portal/logo");
  const email = user.email.toLowerCase();
  if (email === ADMIN_EMAIL) redirect("/portal/admin/clients");
  const notice = (nav, title, body) => <PortalNotice nav={nav} kicker="Logo & brand files" title={title}>{body}</PortalNotice>;
  if (!adminConfigured) return notice(<PortalNav email={user.email} active="logo" />, "Almost ready.", <>Text me at <a href="tel:+18455494425">845-549-4425</a> and send your logo that way for now.</>);

  const db = supabaseAdmin();
  const [{ data: client }, hasBrand, who] = await Promise.all([
    db.from("clients").select("id, name, email").eq("email", email).maybeSingle(),
    emailHasBrand(db, email),
    portalWho(db, email),
  ]);
  const nav = <PortalNav email={user.email} active="logo" brand={hasBrand} />;
  if (!client) return notice(nav, <>Hi — I don&apos;t have your account set up yet.</>, <>You&apos;re signed in as {user.email}, but that email isn&apos;t linked to a client account. Text me at <a href="tel:+18455494425">845-549-4425</a> and I&apos;ll fix it.</>);

  const files = await loadBrandFiles(db, client);
  if (!files.ready) return notice(nav, "Almost ready.", <>This page isn&apos;t switched on yet. Text me your logo at <a href="tel:+18455494425">845-549-4425</a> for now.</>);

  return (
    <PortalFrame nav={nav} className="pt-brand mx-page">
      <PortalTop who={who} page="Logo & brand files" lede={<>Upload your logo and anything else with your brand on it. New logo? Add it here any time and I&apos;ll use it from then on.</>} />
      <section className="cx-section cx-section--tight">
        <div className="cx-wrap">
          <BrandFiles initial={files} />
        </div>
      </section>
    </PortalFrame>
  );
}
