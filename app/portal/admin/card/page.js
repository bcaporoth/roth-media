import QRCode from "qrcode";
import PortalNav from "../../../../components/PortalNav";
import StudioShell from "../../../../components/StudioShell";
import StudioFooter from "../../../../components/StudioFooter";
import CardQrTools from "../../../../components/CardQrTools";
import { requireAdminPage } from "../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { newLeadCount } from "../../../../lib/studio-data";
import { CARD_QR_URL } from "../../../../lib/site";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Your QR code — Studio",
  robots: { index: false },
};

export default async function CardAdminPage() {
  const user = await requireAdminPage();
  const db = supabaseAdmin();
  const monthAgo = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const [newCount, scans30, scansAll, cardLeads, photoSaves] = await Promise.all([
    newLeadCount(),
    db.from("site_events").select("id", { count: "exact", head: true })
      .eq("type", "pageview").eq("utm_source", "qr").eq("path", "/card").gte("created_at", monthAgo),
    db.from("site_events").select("id", { count: "exact", head: true })
      .eq("type", "pageview").eq("utm_source", "qr").eq("path", "/card"),
    db.from("submissions").select("id", { count: "exact", head: true }).eq("kind", "card"),
    db.from("site_events").select("id", { count: "exact", head: true }).eq("type", "event").eq("name", "card_save_photo"),
  ]);
  const svg = await QRCode.toString(CARD_QR_URL, {
    type: "svg",
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#191612", light: "#ffffff" },
  });

  // 2026-12-05, Brandon: "there was a lot of stuff jumping out at me". The
  // code is the page now; the counts and downloads fold away under it.
  const stats = [
    [scans30.count ?? 0, "Scans · 30 days"],
    [scansAll.count ?? 0, "Scans · all time"],
    [cardLeads.count ?? 0, "Leads from the card"],
    [photoSaves.count ?? 0, "Card saved to Photos"],
  ];

  return (
    <>
      <PortalNav email={user.email} isAdmin active="qr" />
      <StudioShell active="card" newCount={newCount} kick="Studio" title="Your QR code">
        <CardQrTools url={CARD_QR_URL} svg={svg} stats={stats} />
      </StudioShell>
      <StudioFooter />
    </>
  );
}
