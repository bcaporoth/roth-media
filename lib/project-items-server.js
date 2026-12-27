// The "In this project" box on a project page (Studio and portal): every
// gallery, quote, bill and form of the client, and which project each is
// filed under (lib/project-items.js, supabase/projects-everywhere.sql).
import { loadPortalAgreements } from "./portal-agreements";

// → { ready, items: [{ type, id, key, title, detail, status, state, href, go, money, amount, kind, day, dayTitle }] }
// ready is false until supabase/projects-everywhere.sql has run.
export async function projectThings(db, day) {
  const clientId = day.client_id;
  const email = String(day.client?.email || "").toLowerCase();
  let ready = true;
  let { data: gals, error } = await db.from("galleries").select("id, title, day_id, media_count, event_date, created_at").eq("client_id", clientId).order("created_at", { ascending: false });
  if (error) {
    ready = false;
    ({ data: gals } = await db.from("galleries").select("id, title, media_count, event_date, created_at").eq("client_id", clientId).order("created_at", { ascending: false }).then((r) => r, () => ({ data: [] })));
  }
  const papers = email ? await loadPortalAgreements(db, email).catch(() => []) : [];
  const { data: days } = await db.from("shoot_days").select("id, title").eq("client_id", clientId);
  const titleOf = Object.fromEntries((days || []).map((d) => [d.id, d.title]));
  const items = [
    ...(gals || []).map((g) => ({
      type: "gallery", id: g.id, key: "g" + g.id, title: g.title || "Gallery",
      detail: `Gallery${g.media_count ? ` · ${g.media_count} photos and videos` : ""}`,
      href: `/portal/gallery/${g.id}`, day: g.day_id || null,
    })),
    // Bookings balances have no row to file; everything else does.
    ...papers.filter((x) => x.type && x.id).map((x) => ({
      ...x,
      title: x.kind === "invoice" && x.what ? x.what : x.title,
      detail: [x.money ? (x.kind === "quote" ? "Quote" : "Bill") : "Form", x.status].filter(Boolean).join(" · "),
    })),
  ].map((x) => ({ ...x, dayTitle: x.day && x.day !== day.id ? titleOf[x.day] || "another project" : "" }));
  return { ready, items };
}
