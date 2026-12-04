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
// Same day he asked "can I not edit this?", so the total and what is paid so
// far can be fixed here too (cash or a check he took by hand). The balance
// link charges whatever is still left.
export async function POST(request) {
  if (!(await isAdminRequest())) return bad("Not authorized", 403);
  if (!adminConfigured) return bad("Not set up", 503);
  const db = supabaseAdmin();
  const body = await request.json().catch(() => ({}));
  try {
    // edit { id, date?: "2027-06-14", total?: 2500, paid?: 1250 } (dollars).
    // "date" is the first version of this, kept so an open page still saves.
    if (body.action === "edit" || body.action === "date") {
      const id = String(body.id || "");
      if (!id) return bad("Which booking?");
      const { data: now, error: e0 } = await db.from("bookings").select("id, total_cents, paid_cents").eq("id", id).maybeSingle();
      if (e0) return bad(e0.message, 500);
      if (!now) return bad("That booking is gone.", 404);
      const patch = {};
      const iso = String(body.date || "");
      if (iso) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return bad("That day does not look right.");
        const day = new Date(`${iso}T12:00:00`);
        if (Number.isNaN(day.getTime())) return bad("That day does not look right.");
        patch.event_date = day.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
      } else if (body.action === "date") return bad("Pick a day first.");
      const cents = (v) => Math.round(Number(v) * 100);
      const has = (v) => v !== undefined && v !== null && v !== "";
      if (has(body.total)) { if (!(Number(body.total) >= 0)) return bad("The total does not look right."); patch.total_cents = cents(body.total); }
      if (has(body.paid)) { if (!(Number(body.paid) >= 0)) return bad("The paid amount does not look right."); patch.paid_cents = cents(body.paid); }
      const total = patch.total_cents ?? now.total_cents, paid = patch.paid_cents ?? now.paid_cents;
      if (paid > total) return bad("Paid so far can not be more than the total.");
      if (!Object.keys(patch).length) return bad("Nothing to save yet.");
      const { data, error } = await db.from("bookings").update(patch).eq("id", id).select(BOOKING_COLS).maybeSingle();
      if (error) return bad(error.message, 500);
      if (!data) return bad("That booking is gone.", 404);
      return NextResponse.json({ ok: true, row: bookingView(data) });
    }
    return bad("Unknown action", 400);
  } catch (e) {
    return bad(e.message || "Something went wrong", 500);
  }
}
