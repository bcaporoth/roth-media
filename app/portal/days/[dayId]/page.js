import "../../../theme/misc.css";
import "../../../theme/journey.css";
import { redirect, notFound } from "next/navigation";
import PortalNav from "../../../../components/PortalNav";
import { PortalFrame } from "../../../../components/PortalViews";
import ShootDay from "../../../../components/ShootDay";
import ProjectThings from "../../../../components/ProjectThings";
import { projectThings } from "../../../../lib/project-items-server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { whoAmI, canOpen, loadDay, dayForClient } from "../../../../lib/scripts-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shoot day", robots: { index: false } };

// The owner's side of a shoot day: the same running order and scripts
// Brandon sees in Studio, editable. Brandon landing here is sent to Studio.
export default async function PortalShootDayPage({ params }) {
  const { dayId } = await params;
  const me = await whoAmI();
  if (!me) redirect(`/portal?next=/portal/days/${encodeURIComponent(dayId)}`);
  let day = null;
  try { day = await loadDay(supabaseAdmin(), dayId); } catch { day = null; }
  if (!day || !canOpen(me, day)) notFound();
  if (me.role === "brandon") redirect(`/portal/admin/clients/${day.client_id}/days/${day.id}`);
  // A project Brandon keeps to himself stays closed to the client.
  if (day.show_client === false) notFound();
  const nav = <PortalNav email={me.email} active="days" brand />;
  const things = await projectThings(supabaseAdmin(), day).catch(() => ({ items: [] }));
  return (
    <PortalFrame nav={nav} className="pt-day mx-page">
      <section className="cx-section cx-section--tight">
        <div className="cx-wrap">
          {day.kind === "job" && !day.scripts.length ? (
            // A job (a website, a listing edit): no scripts to read, so the
            // page is its name, date, notes and what is in it.
            <>
              <p><a href="/portal?tab=shoots" className="pthings-go">← Your projects</a></p>
              <h1 className="cx-h1 cx-h1--long">{day.title}</h1>
              {day.date && <p className="pt-day-when">{new Date(day.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>}
              {day.notes && <p className="pt-note" style={{ whiteSpace: "pre-wrap" }}>{day.notes}</p>}
              <ProjectThings dayId={day.id} role="client" items={things.items} />
              {!things.items.some((x) => x.day === day.id) && <p className="pt-empty">Nothing here yet. Brandon adds the gallery, quote and forms as they come.</p>}
            </>
          ) : (
            <>
              <ProjectThings dayId={day.id} role="client" items={things.items} />
              <ShootDay initial={dayForClient(day)} role="client" backHref="/portal" backLabel="Your portal" printHref={`/portal/days/${dayId}/print`} />
            </>
          )}
        </div>
      </section>
    </PortalFrame>
  );
}
