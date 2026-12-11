// The download lock (2026-12-11). Brandon: "I guess I shouldn't put it behind
// a paywall. That might be kind of unattractive… When I deliver something,
// how do I make sure she pays for it?" So: the client SEES everything, and
// the save / download buttons unlock when the bill is paid.
//
// A gallery is locked when its client has an open bill:
//   - an invoice (Quick bill, custom invoice) that is sent and not paid, or
//   - an agreement they signed and have not paid yet.
// Not a lock: a proposal nobody signed, an expired offer, a voided bill, the
// no-charge Working Agreement, a quote not yet picked, a booking balance.
// The lock is OFF everywhere unless Brandon switches it on for one gallery
// (design.lock = "on", the Download lock switch on the gallery's Details tab).
//
// What it really stops: the page hands out no original-file links and no
// zip. A film still plays from its own file, so someone determined could
// save a film from the player; photos are only ever sent at web size.

import { money, offerExpired } from "./agreements";
import { isNoEmail } from "./no-email";

// → null (open) or { amount: "$175", cents, href: "/sign/<token>", count }
export async function galleryLock(db, gallery) {
  try {
    if (!gallery || !gallery.client_id || gallery.design?.lock !== "on") return null;
    const { data: c } = await db.from("clients").select("email").eq("id", gallery.client_id).maybeSingle();
    const email = String(c?.email || "").trim();
    if (!email || isNoEmail(email)) return null;
    const { data, error } = await db.from("agreements").select("token, kind, amount_cents, status, created_at").ilike("client_email", email).in("status", ["sent", "signed"]).order("created_at", { ascending: true });
    if (error) return null;
    const open = (data || []).filter((a) => a.kind !== "general" && a.amount_cents > 0 && !offerExpired(a) && (a.kind === "invoice" || a.status === "signed"));
    if (!open.length) return null;
    const cents = open.reduce((n, a) => n + a.amount_cents, 0);
    return { amount: money(cents), cents, href: `/sign/${open[0].token}`, count: open.length };
  } catch {
    return null; // never block a gallery because the check itself failed
  }
}
