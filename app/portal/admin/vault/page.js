import PortalNav from "../../../../components/PortalNav";
import StudioShell from "../../../../components/StudioShell";
import StudioFooter from "../../../../components/StudioFooter";
import VaultList from "../../../../components/VaultList";
import { requireAdminPage } from "../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { newLeadCount } from "../../../../lib/studio-data";
import { listReleases } from "../../../../lib/projects-server";
import { AGREEMENT_KINDS } from "../../../../lib/agreements";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vault — Studio", robots: { index: false } };

// Studio → More → Vault: every signed release, newest first — the name, the
// kind, the signature, and the exact words they agreed to. Print any one.
export default async function VaultPage() {
  const user = await requireAdminPage();
  const db = supabaseAdmin();
  // 2026-12-11: signed client agreements live here too ("The vault has absolutely nothing inside of it.
  // I should probably have agreements from my clients"). Anything with a signature, newest first.
  const [newCount, releases, signedRes] = await Promise.all([
    newLeadCount(),
    listReleases(db).catch(() => null),
    db.from("agreements").select("id, kind, client_name, client_email, business, period, amount_cents, status, text_version, agreement_text, signed_name, signed_at, signed_ip").not("signed_at", "is", null).neq("status", "void").order("signed_at", { ascending: false }).limit(500).then((r) => r, () => ({ data: [] })),
  ]);
  const signed = (signedRes.data || []).map((a) => ({ ...a, title: AGREEMENT_KINDS[a.kind]?.title || "Agreement" }));
  return (
    <>
      <PortalNav email={user.email} isAdmin active="admin" />
      <StudioShell active="vault" newCount={newCount} kick="Studio" title="Vault" wide>
        <VaultList initial={releases} agreements={signed} />
      </StudioShell>
      <StudioFooter />
    </>
  );
}
