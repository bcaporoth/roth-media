import "../../../theme/misc.css";
import "../../../theme/journey.css";
import "../../../theme/client-day.css";
import { redirect, notFound } from "next/navigation";
import PortalNav from "../../../../components/PortalNav";
import { PortalFrame } from "../../../../components/PortalViews";
import ClientDay from "../../../../components/ClientDay";
import ProjectThings from "../../../../components/ProjectThings";
import { projectThings } from "../../../../lib/project-items-server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { whoAmI, canOpen, loadDay, dayForClient } from "../../../../lib/scripts-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shoot day", robots: { index: false } };
// Anyone can pinch to zoom their scripts: people with low vision need it.
export const viewport = { width: "device-width", initialScale: 1, maximumScale: 5, userScalable: true, viewportFit: "cover" };

// The client's side of a shoot day (components/ClientDay.js). Brandon landing
// here is sent to Studio, unless he asked to see what the client sees
// (?see=client, from the project's tools): looking only, hidden projects too.
export default async function PortalShootDayPage({ params, searchParams }) {
  const { dayId } = await params;
  const see = (await searchParams)?.see === "client";
  const me = await whoAmI();
  if (!me) redirect(`/portal?next=/portal/days/${encodeURIComponent(dayId)}`);
  let day = null;
  try { day = await loadDay(supabaseAdmin(), dayId); } catch { day = null; }
  if (!day || !canOpen(me, day)) notFound();
  const preview = me.role === "brandon" && see;
  if (me.role === "brandon" && !preview) redirect(`/portal/admin/clients/${day.client_id}/days/${day.id}`);
  // A project Brandon keeps to himself stays closed to the client.
  if (day.show_client === false && !preview) notFound();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const first = (day.client?.name || "").trim().split(/\s+/)[0] || "your client";
  const nav = <PortalNav email={me.email} active="days" brand />;
  const things = await projectThings(supabaseAdmin(), day).catch(() => ({ items: [] }));
  return (
    <PortalFrame nav={nav} className="pt-day mx-page">
      <section className="cx-section cx-section--tight">
        <div className="cx-wrap">
          {preview && <p className="cday-peek">This is what {first} sees{day.show_client === false ? `, once you show ${first} this project` : ""}. Nothing you tap here is saved. <a href={`/portal/admin/clients/${day.client_id}/days/${day.id}`}>Back to the Studio</a></p>}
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
            <ClientDay initial={dayForClient(day)} today={today} preview={preview} printHref={preview ? "" : `/portal/days/${dayId}/print`} things={<ProjectThings dayId={day.id} role="client" items={things.items} />} />
          )}
        </div>
      </section>
    </PortalFrame>
  );
}
