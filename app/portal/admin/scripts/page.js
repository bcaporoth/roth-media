import PortalNav from "../../../../components/PortalNav";
import StudioShell from "../../../../components/StudioShell";
import StudioFooter from "../../../../components/StudioFooter";
import ScriptsSheet from "../../../../components/ScriptsSheet";
import { requireAdminPage } from "../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { newLeadCount } from "../../../../lib/studio-data";
import { listAllScripts } from "../../../../lib/scripts-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scripts — Command Center", robots: { index: false } };

// Command Center → Shoots → Scripts (2026-12-02, Brandon: "create something
// for ourselves like a spreadsheet … that houses their script"). Every script
// from every client on one sheet. Brandon only; a row opens that script on
// its project page.
export default async function ScriptsPage() {
  const user = await requireAdminPage();
  const [newCount, rows] = await Promise.all([newLeadCount(), listAllScripts(supabaseAdmin()).catch(() => null)]);
  return (
    <>
      <PortalNav email={user.email} isAdmin active="admin" />
      <StudioShell active="scripts" newCount={newCount} kick="Command Center" title="Scripts" wide>
        <ScriptsSheet initial={rows} />
      </StudioShell>
      <StudioFooter />
    </>
  );
}
