import { NextResponse } from "next/server";
import { isAdminRequest } from "../../../../lib/admin-guard";
import { adminConfigured, supabaseAdmin } from "../../../../lib/supabase-admin";
import { BOOKING_COLS, bookingView } from "../../../../lib/money-view";

export const dynamic = "force-dynamic";
const bad = (error, status = 422) => NextResponse.json({ error }, { status });

// Command Center → a payment row → "Set the date" (2026-12-04). Brandon got
// the "date I can't read" line in his morning email every day for a wedding
// with no date on file, and had no way to fix it: "shouldn't I be able to fix
// the date or edit this". This writes the day into bookings.event_date as
// words ("June 14, 2027"), the same shape a couple types at checkout, so the
// 14-days-before rule (lib/balances.js) can read it. Nothing is sent to anyone.
//   date { id, date: "2027-06-14" }
export async function POST(request) {
  if (!(await isAdminRequest())) return bad("Not authorized", 403);
  if (!adminConfigured) return bad("Not set up", 503);
  const db = supabaseAdmin();
  const body = await request.json().catch(() => ({}));
  try {
    if (body.action === "date") {
      const id = String(body.id || "");
      const iso = String(body.date || "");
      if (!id) return bad("Which booking?");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return bad("Pick a day first.");
      const day = new Date(`${iso}T12:00:00`);
      if (Number.isNaN(day.getTime())) return bad("That day does not look right.");
      const words = day.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
      const { data, error } = await db.from("bookings").update({ event_date: words }).eq("id", id).select(BOOKING_COLS).maybeSingle();
      if (error) return bad(error.message, 500);
      if (!data) return bad("That booking is gone.", 404);
      return NextResponse.json({ ok: true, row: bookingView(data) });
    }
    return bad("Unknown action", 400);
  } catch (e) {
    return bad(e.message || "Something went wrong", 500);
  }
}
