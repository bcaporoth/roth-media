import PortalNav from "../../../../components/PortalNav";
import StudioShell from "../../../../components/StudioShell";
import StudioFooter from "../../../../components/StudioFooter";
import PlateBoard from "../../../../components/PlateBoard";
import { requireAdminPage } from "../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { newLeadCount } from "../../../../lib/studio-data";
import { plate } from "../../../../lib/plate";
import { loadPlateState } from "../../../../lib/plate-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "My plate — Studio", robots: { index: false } };

export default async function PlatePage() {
  const user = await requireAdminPage();
  const db = supabaseAdmin();
  const [newCount, res, state] = await Promise.all([
    newLeadCount().catch(() => 0),
    db.from("shoots").select("id, title, kind, status, client_name, date, start_time, time_note, final_due, sneak_due, final_delivered_at, sneak_delivered_at").order("date", { ascending: true, nullsFirst: false }),
    loadPlateState(db).catch(() => ({ tasks: [], work: {}, hidden: {} })),
  ]);
  return (
    <>
      <PortalNav email={user.email} isAdmin active="admin" />
      <StudioShell active="plate" newCount={newCount} kick="Studio" title="My plate" wide>
        {res.error ? <p className="today-empty">Shoots did not load. Try again in a minute.</p> : <PlateBoard plate={plate(res.data || [], state, new Date())} />}
      </StudioShell>
      <StudioFooter />
    </>
  );
}
