import { notFound } from "next/navigation";
import "../../../../../studio.css";
import "../../../../../../../theme/journey.css";
import "./doc.css";
import DayDoc from "../../../../../../../../components/DayDoc";
import { requireAdminPage } from "../../../../../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../../../../../lib/supabase-admin";
import { loadDay, aiConfigured } from "../../../../../../../../lib/scripts-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit — Studio", robots: { index: false } };

// The whole project as one page to type on (components/DayDoc.js). No Studio
// menu around it: just the words, like opening a Google Doc.
export default async function AdminDayEditPage({ params }) {
  await requireAdminPage();
  const { id, dayId } = await params;
  const day = await loadDay(supabaseAdmin(), dayId);
  if (!day) notFound();
  const project = `/portal/admin/clients/${id}/days/${dayId}`;
  return <DayDoc initial={day} aiReady={aiConfigured} backHref={project} printHref={`${project}/print`} />;
}
