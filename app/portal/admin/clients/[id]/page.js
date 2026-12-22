import { notFound } from "next/navigation";
import PortalNav from "../../../../../components/PortalNav";
import StudioShell from "../../../../../components/StudioShell";
import StudioFooter from "../../../../../components/StudioFooter";
import ClientProfile from "../../../../../components/ClientProfile";
import { clientAddresses } from "../../../../../lib/client-addresses";
import { requireAdminPage } from "../../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../../lib/supabase-admin";
import { r2Configured, signedUrl, photoKey } from "../../../../../lib/r2";
import { ensureReferralCode, listReferrals } from "../../../../../lib/referrals";
import { newLeadCount } from "../../../../../lib/studio-data";
import { clientStage, clientType } from "../../../../../lib/intake";
import { resendConfigured } from "../../../../../lib/resend";
import { BOOKING_COLS, bookingView } from "../../../../../lib/money-view";
import { loadBrand } from "../../../../../lib/brand-server";
import { completeness } from "../../../../../lib/brand";
import { listDays } from "../../../../../lib/scripts-server";
import { findAuthUser, accountView } from "../../../../../lib/auth-users";
import { isNoEmail } from "../../../../../lib/no-email";
import { AGREEMENT_KINDS, money as agMoney, offerExpired, signOnly } from "../../../../../lib/agreements";
import { loadPlans } from "../../../../../lib/plan-status";
import { paidLine, selectPaid } from "../../../../../lib/paid-by-hand";

export const dynamic = "force-dynamic";

export const metadata = { title: "Client — Studio", robots: { index: false } };

// One client, everything the site knows about them: intake answers, call
// sheets, shoots, galleries, payments, messages. Joined by email.
export default async function ClientPage({ params }) {
  const user = await requireAdminPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = supabaseAdmin();
  let { data: client, error } = await db.from("clients").select("id, email, name, phone, notes, created_at, referral_code, inspo").eq("id", id).maybeSingle();
  if (error) ({ data: client, error } = await db.from("clients").select("id, email, name, phone, notes, created_at, referral_code").eq("id", id).maybeSingle());
  if (error) ({ data: client, error } = await db.from("clients").select("id, email, name, phone, notes, created_at").eq("id", id).maybeSingle());
  if (error) ({ data: client } = await db.from("clients").select("id, email, name, created_at").eq("id", id).maybeSingle());
  if (!client) notFound();
  const email = client.email.toLowerCase();

  const [{ data: subs }, { data: shoots }, { data: owned }, { data: payments }] = await Promise.all([
    db.from("submissions").select("id, created_at, updated_at, kind, name, email, phone, subject, summary, fields, notes, status, utm").eq("email", email).order("created_at", { ascending: false }),
    db.from("shoots").select("id, title, kind, status, date, start_time, address, place_label, notes").eq("client_email", email).order("date", { ascending: false, nullsFirst: false }).then((r) => r, () => ({ data: [] })),
    db.from("galleries").select("id, title, share_token, cover_filename, media_count, event_date, created_at, ready_sent_at, review_requested_at, referral_sent_at, rebook_nudged_at").eq("client_id", client.id).order("created_at", { ascending: false })
      .then((r) => (r.error ? db.from("galleries").select("id, title, share_token, cover_filename, media_count, event_date, created_at").eq("client_id", client.id).order("created_at", { ascending: false }) : r)),
    db.from("payments").select("id, amount_cents, paid_on, note").eq("client_id", client.id).order("paid_on", { ascending: false }).then((r) => r, () => ({ data: [] })),
  ]);
  // What they've paid through the site. Stripe checkouts write `bookings`
  // (lib/booking.js), matched by email; the old `payments` table above is
  // still read so anything recorded there keeps showing.
  let bookings = [];
  let bookingsReady = true;
  try {
    const { data: b, error: bErr } = await db.from("bookings").select(BOOKING_COLS).eq("email", email).order("created_at", { ascending: false });
    if (bErr) bookingsReady = false;
    else bookings = (b || []).map((row) => bookingView(row));
  } catch { bookingsReady = false; }
  // What they were sent to sign (Forms tab → Agreements). A quote makes its
  // own row here once it is signed.
  let agreements = [];
  let agreementsReady = true;
  try {
    const { data: ag, error: agErr } = await selectPaid((cols) => db.from("agreements").select(cols).ilike("client_email", email).neq("status", "void").order("created_at", { ascending: false }).limit(50), "id, created_at, token, kind, amount_cents, paid_cents, paid_at, period, sign_required, status, signed_at");
    if (agErr) agreementsReady = false;
    else {
      const on = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
      agreements = (ag || []).map((a) => {
        const k = AGREEMENT_KINDS[a.kind] || AGREEMENT_KINDS.upkeep;
        const needsSign = a.kind !== "invoice" && a.sign_required;
        const [status, tone] = a.status === "paid" ? [a.sign_required && a.signed_at ? "Signed and paid" : "Paid", "done"]
          : a.status === "signed" && signOnly(a.kind) ? ["Signed", "done"]
          : a.status === "signed" ? ["Signed, not paid yet", "part"]
          : offerExpired(a) ? ["Expired", ""]
          : [needsSign ? "Waiting on their signature" : "Waiting on payment", ""];
        const amt = a.amount_cents ? agMoney(a.status === "paid" ? a.paid_cents || a.amount_cents : a.amount_cents) : "";
        return { id: a.id, title: `${k.title}${a.period ? ` · ${a.period}` : ""}`, status, tone, detail: [amt, a.signed_at ? `signed ${on(a.signed_at)}` : `sent ${on(a.created_at)}`, a.status === "paid" ? paidLine(a) : ""].filter(Boolean).join(" · "), href: `/sign/${a.token}`, paid: a.status === "paid", signed: Boolean(a.signed_at), bill: a.kind === "invoice", plan: a.kind === "plan", general: a.kind === "general", signOnly: signOnly(a.kind), what: a.period || "", amount: amt, owed: a.status === "paid" || signOnly(a.kind) || offerExpired(a) ? 0 : a.amount_cents || 0 };
      });
    }
  } catch { agreementsReady = false; }
  // A started monthly plan: its live Stripe state, for the Stop button (lib/plan-status.js).
  try {
    if (agreements.some((a) => a.plan && a.paid)) {
      const live = await loadPlans(db, email);
      agreements = agreements.map((a) => { const p = live.find((x) => x.id === a.id); return p ? { ...a, planState: p.state, planLine: p.line } : a; });
    }
  } catch {}
  let shared = [];
  try {
    const { data: m } = await db.from("gallery_members").select("galleries(id, title, share_token, cover_filename, media_count, event_date, created_at)").eq("client_id", client.id);
    shared = (m || []).map((x) => x.galleries).filter(Boolean).map((g) => ({ ...g, shared: true }));
  } catch {}
  // Each gallery row on the client page shows its cover picture (2026-12-04).
  const galleries = await Promise.all([...(owned || []), ...shared].map(async (g) => ({
    ...g,
    coverUrl: r2Configured && g.cover_filename ? await signedUrl(photoKey(g.id, "thumb", g.cover_filename)).catch(() => null) : null,
  })));
  // Brand palette summary (supabase/brand.sql; ready:false until it has run).
  const b = await loadBrand(db, client.id, { admin: true }).catch(() => ({ ready: false }));
  const brand = !b.ready ? { ready: false } : !b.palette ? { ready: true, palette: null } : {
    ready: true,
    palette: { invited_at: b.palette.invited_at, updated_at: b.palette.updated_at, updated_by: b.palette.updated_by, created_at: b.palette.created_at },
    progress: (({ essentials, deep, pct }) => ({ done: essentials.done, of: essentials.of, deep: deep.pct, pct }))(completeness(b.palette.data, b.assets)),
    plan: (({ draft, published, published_at, generated_at }) => ({
      items: draft?.items?.length || 0,
      published: Boolean(published?.items?.length),
      published_at: published_at || null,
      generated_at: generated_at || null,
    }))(b.palette.brandon_notes?._plan || {}),
    logo: b.assets.find((a) => a.kind === "logo" && /^image\//.test(a.mime || "") && a.label === "Main logo")?.url || b.assets.find((a) => a.kind === "logo" && /^image\//.test(a.mime || ""))?.url || "",
  };
  const all = subs || [];
  // Their address book: brief answers + shoot days + Shoots calendar.
  const { data: dayPlaces } = await db.from("shoot_days").select("title, date, location, updated_at").eq("client_id", client.id).then((r) => r, () => ({ data: [] }));
  // all already holds their "addresses" row (their own list from Settings).
  const addresses = clientAddresses({ subs: all, days: dayPlaces || [], shoots: shoots || [] });
  const data = {
    addresses,
    client: { ...client, phone: client.phone || "", notes: client.notes || "", referral_code: client.referral_code || "" },
    intakes: all.filter((s) => s.kind === "intake"),
    intakeSent: all.find((s) => s.kind === "intake_sent") || null,
    calls: all.filter((s) => s.kind === "call"),
    discovery: all.find((s) => s.kind === "discovery") || null,
    messages: all.filter((s) => !["intake", "intake_sent", "discovery", "call", "cart", "addresses", "quote_offer", "quote_settings"].includes(s.kind)),
    cart: all.find((s) => s.kind === "cart") || null, // their Shop cart (lib/shop.js)
    // Quotes sent to them (Studio → Money → Quotes), newest first.
    quotes: all.filter((s) => s.kind === "quote_offer" && s.utm?.status !== "deleted").map((s) => ({ id: s.id, created_at: s.created_at, summary: s.summary || "", status: s.utm?.status || "sent", token: s.utm?.token || "", paid: s.utm?.paid || 0, viewedAt: s.utm?.viewedAt || null, sentAt: s.utm?.sentAt || s.created_at, payBy: s.utm?.payBy || "", billId: s.utm?.billId || "" })),
    shoots: shoots || [],
    galleries,
    payments: payments || [],
    bookings,
    bookingsReady,
    agreements,
    agreementsReady,
    brand,
    days: await listDays(db, client.id).catch(() => null), // null = table not created yet
    account: isNoEmail(email) ? null : accountView(await findAuthUser(db, email).catch(() => null)),
    stage: clientStage({ subs: all, shoots: shoots || [], galleries }),
    type: clientType({ subs: all, shoots: shoots || [] }),
    referral: await (async () => {
      const code = await ensureReferralCode(db, client).catch(() => null);
      const { ready, rows } = await listReferrals(db, { email });
      return { ready, code, sent: rows.filter((r) => r.referrer_email === email), got: rows.find((r) => r.referred_email === email) || null };
    })(),
  };
  const newCount = await newLeadCount();
  return (
    <>
      <PortalNav email={user.email} isAdmin active="admin" />
      <StudioShell active="clients" newCount={newCount} kick="Studio · Clients" title={client.name || client.email}>
        <ClientProfile initial={data} emailReady={resendConfigured} />
      </StudioShell>
      <StudioFooter />
    </>
  );
}
