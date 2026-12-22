import { notFound } from "next/navigation";
import "../../../../../../theme/journey.css";
import PortalNav from "../../../../../../../components/PortalNav";
import StudioShell from "../../../../../../../components/StudioShell";
import StudioFooter from "../../../../../../../components/StudioFooter";
import ShootDay from "../../../../../../../components/ShootDay";
import ProjectThings from "../../../../../../../components/ProjectThings";
import { projectThings } from "../../../../../../../lib/project-items-server";
import { requireAdminPage } from "../../../../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../../../../lib/supabase-admin";
import { newLeadCount } from "../../../../../../../lib/studio-data";
import { loadDay, aiConfigured } from "../../../../../../../lib/scripts-server";
import { resendConfigured } from "../../../../../../../lib/resend";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shoot day — Studio", robots: { index: false } };

// Studio → Clients → profile → one shoot day. The owner opens the same day
// from their portal (/portal/days/<id>); both edit the same scripts.
export default async function AdminShootDayPage({ params }) {
  const user = await requireAdminPage();
  const { id, dayId } = await params;
  let day = null;
  let err = "";
  try { day = await loadDay(supabaseAdmin(), dayId); } catch (e) { err = e.message; }
  if (!day && !err) notFound();
  const newCount = await newLeadCount();
  // Its gallery, quote, bills and forms, and whether the client sees it.
  const things = day ? await projectThings(supabaseAdmin(), day).catch(() => ({ ready: false, items: [] })) : null;
  return (
    <>
      <PortalNav email={user.email} isAdmin active="admin" />
      <StudioShell active="clients" newCount={newCount} kick={`Studio · Clients · ${day?.client?.name || ""}`} title="Project" wide>
        {err
          ? <p className="sm-sqlhint">{/shoot_days|scripts/.test(err) ? <>Shoot days aren&apos;t set up yet — run <code>supabase/shoot-days.sql</code> once in the Supabase SQL editor.</> : err}</p>
          : <>
            <ProjectThings dayId={day.id} role="brandon" ready={things.ready} items={things.items} show={day.show_client !== false} clientFirst={(day.client?.name || "").split(" ")[0] || "They"} />
            <ShootDay initial={day} role="brandon" aiReady={aiConfigured} emailReady={resendConfigured} backHref={`/portal/admin/clients/${id}`} backLabel={day.client?.name || "Client"} printHref={`/portal/admin/clients/${id}/days/${dayId}/print`} />
          </>}
      </StudioShell>
      <StudioFooter />
    </>
  );
}
