import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import PrintButton from "../../../../../components/PrintButton";
import "../../../../theme/client-day.css";
import DayPrintSheet from "../../../../../components/DayPrintSheet";
import ClientPrintSheet from "../../../../../components/ClientPrintSheet";
import { supabaseAdmin } from "../../../../../lib/supabase-admin";
import { whoAmI, canOpen, loadDay, dayForClient } from "../../../../../lib/scripts-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shoot day — print", robots: { index: false } };

export default async function PortalDayPrintPage({ params }) {
  const { dayId } = await params;
  const me = await whoAmI();
  if (!me) redirect(`/portal?next=/portal/days/${encodeURIComponent(dayId)}`);
  const day = await loadDay(supabaseAdmin(), dayId).catch(() => null);
  if (!day || !canOpen(me, day)) notFound();
  // A project Brandon keeps to himself stays closed to the client, on paper too.
  if (me.role !== "brandon" && day.show_client === false) notFound();
  return (
    <div className="sprint-page">
      <nav className="sprint-bar no-print">
        <Link href={`/portal/days/${dayId}`}>← Back to the day</Link>
        <PrintButton /><span className="sprint-bar-hint">⌘P / Ctrl+P → Save as PDF</span>
      </nav>
      <main id="main">{me.role === "brandon" ? <DayPrintSheet day={day} tips /> : <ClientPrintSheet day={dayForClient(day)} />}</main>
    </div>
  );
}
