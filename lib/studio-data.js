import { supabaseAdmin } from "./supabase-admin";
import { LEAD_KINDS } from "./lead-intel";

// New leads (plus unread client notes) for the Today tab badge. Missing table (studio.sql not run
// yet) reads as zero rather than breaking the page.
export async function newLeadCount() {
  const db = supabaseAdmin();
  const [{ count, error }, notes] = await Promise.all([
    // The badge sits on Today (2026-12-16): New leads waiting on a first reply.
    // It clears when you Text / Call / Email them, or Book it / Not a fit.
    db.from("submissions")
      .select("id", { count: "exact", head: true })
      .eq("status", "new")
      .in("kind", [...LEAD_KINDS])
      .or("source_path.is.null,source_path.not.like./portal/admin*"),
    // Client notes Brandon hasn't opened count too (0 until client-notes.sql has run).
    db.from("client_notes").select("id", { count: "exact", head: true }).eq("who", "client").is("seen_at", null).then((r) => (r.error ? 0 : r.count || 0), () => 0),
  ]);
  return (error ? 0 : count || 0) + notes;
}
