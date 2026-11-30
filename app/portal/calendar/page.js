import { redirect } from "next/navigation";

// The client calendar was removed 2026-11-30 (Brandon: "I do not like the
// calendar feature for my clients"). Old links land on the portal home.
// Dates clients already saved stay in the database and still show on
// Brandon's own calendar in the Command Center.
export const dynamic = "force-dynamic";
export default function CalendarPage() {
  redirect("/portal");
}
