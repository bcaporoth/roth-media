import { NextResponse } from "next/server";
import { adminConfigured, supabaseAdmin } from "../../../../lib/supabase-admin";
import { resendConfigured, sendEmail } from "../../../../lib/resend";
import { unreadForBrandon } from "../../../../lib/notes-server";
import { afterDeliveryList, afterDeliveryLine } from "../../../../lib/after-delivery";
import { LEAD_ALERT_TO } from "../../../../lib/studio-emails";
import { wrapHtml } from "../../../../lib/client-email";
import { buildLeadBoard } from "../../../../lib/lead-intel";
import { balancesToSend, balanceLine } from "../../../../lib/balances";
import { loadPlans, planAlerts } from "../../../../lib/plan-status";
import { loadMoney } from "../../../../lib/money-page";
import { loadPlateState } from "../../../../lib/plate-server";
import { taxFor, taxEmailLine } from "../../../../lib/tax-set-aside";
import { PARTNERS } from "../../../../lib/partners";
import { partnerAgreement, rateDates } from "../../../../lib/partner-stats";
import { owedList, owedLine } from "../../../../lib/delivery";
import { musicEmailLines } from "../../../../lib/music-server";

export const dynamic = "force-dynamic";

// Every morning (vercel.json): one email to Brandon — wedding balances to
// send first (due within 14 days, with the link ready), then each open lead
// and the next move on it. Nothing to chase = no email.
// Plus "Owed": shoots that are done but not delivered yet, most urgent first
// (needs supabase/studio-2.sql; without it the brief is exactly what it was).
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  if (!adminConfigured) return NextResponse.json({ ok: false, reason: "not configured" });
  const dry = new URL(request.url).searchParams.get("dry") === "1";
  const db = supabaseAdmin();
  const since = new Date(Date.now() - 14 * 86400000).toISOString();

  // Leads from the last two weeks, plus any older open lead with a follow-up
  // date set (a reminder set for next month must still fire next month).
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const SUB_COLS = "id, created_at, updated_at, kind, status, name, email, phone, summary, visitor, next_follow_up, first_contacted_at";
  const [subsRes, evRes, fuRes] = await Promise.all([
    db.from("submissions").select(SUB_COLS).not("kind", "in", "(partner,partner_lead,partner_month,call,discovery,intake_sent,coupon,quote_offer,quote_settings,plate)").gte("created_at", since),
    db.from("site_events").select("created_at, type, name, path, utm_source, visitor").eq("type", "event").gte("created_at", since).limit(5000),
    db.from("submissions").select(SUB_COLS).in("status", ["new", "contacted"]).lte("next_follow_up", todayKey).lt("created_at", since).then((r) => r, () => ({ data: [] })),
  ]);
  if (subsRes.error && /next_follow_up|first_contacted_at/.test(subsRes.error.message)) {
    // studio-2.sql not run yet: fall back to the columns that exist.
    const again = await db.from("submissions").select("id, created_at, updated_at, kind, status, name, email, phone, summary, visitor").not("kind", "in", "(partner,partner_lead,partner_month,call,discovery,intake_sent,coupon,quote_offer,quote_settings,plate)").gte("created_at", since);
    subsRes.data = again.data; subsRes.error = again.error;
  }
  if (!subsRes.error && fuRes?.data?.length) subsRes.data = [...(subsRes.data || []), ...fuRes.data];
  if (subsRes.error) return NextResponse.json({ error: subsRes.error.message }, { status: 500 });

  const open = buildLeadBoard(subsRes.data || [], evRes.data || []).filter((l) => l.open);
  const overdue = open.filter((l) => l.overdue);
  let bal = { due: [], unclear: [] };
  try { bal = await balancesToSend(db); } catch {}
  // A booking with no day on file used to be in here every single morning.
  // 2026-12-04, Brandon: "this needs to stop… not get the emails sent to me
  // every day." He can set the day on the payment row now (Money → Payments,
  // or the client's page); until he does, it is a Monday-only reminder.
  if (new Date().toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "long" }) !== "Monday") bal.unclear = [];
  // Sneak peeks and finished work still owed to clients. The explicit column
  // list makes this query fail (and the block stay out) until studio-2.sql
  // has been run — nothing else in the brief depends on it.
  let owed = [];
  try {
    const res = await db.from("shoots").select("id, title, kind, status, date, start_time, time_note, lat, lng, client_name, sneak_due, final_due, sneak_delivered_at, final_delivered_at").neq("status", "cancelled");
    if (!res.error) owed = owedList(res.data || []);
  } catch {}
  const owedOverdue = owed.filter((x) => x.d.overdue);
  const OWED_MAX = 12;
  // Partner-rate reviews coming up (or just missed) — from 14 days before to 30 after.
  const reviews = [];
  for (const [slug, p] of Object.entries(PARTNERS)) {
    try {
      const a = await partnerAgreement(slug);
      const d = a?.active && rateDates(a, p.months || 3);
      if (!d) continue;
      const days = Math.round((d.reviewBy.getTime() - Date.now()) / 86400000);
      if (days <= 14 && days >= -30) reviews.push(`${a.business || p.first}: ${p.months || 3}-month partner review ${days >= 0 ? `due in ${days} day${days === 1 ? "" : "s"}` : `${-days} days overdue`} (by ${d.reviewBy.toLocaleDateString("en-US", { month: "short", day: "numeric" })}). Go over the report together and agree the rate after ${d.lockedUntil.toLocaleDateString("en-US", { month: "short", day: "numeric" })}. A new rate needs 30 days' written notice.\nReport + numbers: https://rothmediaco.com/portal/admin/partners`);
    } catch {}
  }
  // Mondays: the weekly Google Business Profile post (town names help the map ranking).
  const POST_IDEAS = [
    "A reel from your latest shoot + \"Filmed in [town]. Booking [month] dates now.\"",
    "A behind-the-scenes photo + one line on what the client wanted and how it turned out",
    "A wedding sneak-peek still + \"Sneak peeks in 48 hours, full film in 12 weeks. Waverly, Sayre, Athens, Elmira, Corning.\"",
    "A local business you filmed + \"Content Day at [business], [town]: one shoot, a month of posts.\"",
  ];
  const etDay = new Date().toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "long" });
  const weekNo = Math.floor(Date.now() / (7 * 86400000));
  const gbpNudge = etDay === "Monday" ? [`GOOGLE POST THIS WEEK (2 min, helps you rank in the map results):\n${POST_IDEAS[weekNo % POST_IDEAS.length]}\nPost it: search "my business" on Google → Posts → Add post. Add a Book button to rothmediaco.com/quote.`] : [];
  // Client notes Brandon hasn't answered — top of the email, they're the quickest wins.
  const notes = (await unreadForBrandon(db).catch(() => [])) || [];
  const noteLines = notes.map((n) => `${n.name}${n.count > 1 ? ` (${n.count} notes)` : ""}: "${String(n.latest).slice(0, 160)}"\nReply: https://rothmediaco.com/portal/admin/clients/${n.id}#notes`);
  const afterCount = (await afterDeliveryList(db).catch(() => [])).length;
  // Project follow-ups (documentary work): testimonial, referral, anniversary, purge notice — due today or earlier.
  const pfu = await db.from("followups").select("id, project_id, kind, label, due").eq("status", "scheduled").lte("due", todayKey).order("due", { ascending: true }).limit(12).then(async (r) => { if (r.error || !r.data?.length) return []; const ids = [...new Set(r.data.map((x) => x.project_id))]; const { data: ps } = await db.from("projects").select("id, title, client_name").in("id", ids); const t = Object.fromEntries((ps || []).map((x) => [x.id, x])); return r.data.map((x) => ({ ...x, project: t[x.project_id] })); }, () => []);
  const pfuLine = (x) => `${x.project?.title || "Project"}${x.project?.client_name ? ` (${x.project.client_name})` : ""} — ${x.label}${x.due < todayKey ? ` · was due ${x.due}` : ""}\nMark done: https://rothmediaco.com/portal/admin/projects/${x.project_id}`;
  // A monthly plan stopped since yesterday, or a card that failed (lib/plan-status.js).
  const planNews = planAlerts(await loadPlans(db).catch(() => []));
  // "Save my 33%": tax money not put away yet, last month and this one (lib/tax-set-aside.js).
  const taxNews = [];
  try {
    const plate = await loadPlateState(db);
    for (const which of ["last", "this"]) {
      const mm = await loadMoney(db, which);
      const text = taxEmailLine(mm.range.label, taxFor({ paidCents: mm.paidCents, fees: mm.fees, savedCents: plate.tax?.[mm.range.key] }));
      if (text) taxNews.push(text);
    }
  } catch {}
  // Music clearing: post links clients sent, and the shared link when it is about to run out (lib/music-server.js).
  const musicNews = await musicEmailLines(db);
  if (!musicNews.length && !taxNews.length && !planNews.length && !open.length && !bal.due.length && !bal.unclear.length && !reviews.length && !gbpNudge.length && !owed.length && !notes.length && !afterCount && !pfu.length) return NextResponse.json({ ok: true, open: 0, balances: 0, sent: false });

  const line = (l) => `${l.overdue ? "OVERDUE · " : ""}${l.name}${l.summary ? ` (${l.summary})` : ""}\n→ ${l.next.text}`;
  const after = (await afterDeliveryList(db).catch(() => [])).slice(0, 12);
  const fus = open.filter((l) => l.followDue);
  const fuLine = (l) => `${l.name}${l.summary ? ` (${l.summary})` : ""} — you set ${l.followUp === todayKey ? "today" : `for ${l.followUp}`}\nOpen: https://rothmediaco.com/portal/admin/inbox`;
  const body = [
    ...(taxNews.length ? ["TAXES. Move this in your bank, then tap Save my 33%:", ...taxNews, "Tap it here: https://rothmediaco.com/portal/admin/money"] : []),
    ...(planNews.length ? [`MONTHLY PLANS (${planNews.length}):`, ...planNews] : []),
    ...(musicNews.length ? ["MUSIC TO CLEAR:", ...musicNews] : []),
    ...(notes.length ? [`CLIENT NOTES WAITING ON YOU (${notes.length}):`, ...noteLines] : []),
    ...(fus.length ? [`FOLLOW-UPS YOU SET (${fus.length}):`, ...fus.map(fuLine)] : []),
    ...(after.length ? [`AFTER DELIVERY (${after.length}) — review asks, friend codes, rebooks. Each one is a text from you:`, ...after.map(afterDeliveryLine)] : []),
    ...(pfu.length ? [`PROJECT FOLLOW-UPS (${pfu.length}) — a text or call from you, then mark it done:`, ...pfu.map(pfuLine)] : []),
    ...gbpNudge,
    ...(reviews.length ? [`PARTNER REVIEW (${reviews.length}):`, ...reviews] : []),
    ...(bal.due.length ? [`WEDDING BALANCES TO SEND (${bal.due.length}). Text or email each couple their link:`, ...bal.due.map(balanceLine)] : []),
    ...(bal.unclear.length ? [`Balances with a date I can't read (${bal.unclear.length}). Set the date on the payment (Money, then Payments) and this goes away:`, ...bal.unclear.map((r) => `${r.name} — $${r.owed.toLocaleString("en-US")} · date on file: "${r.event || "none"}"\nLink: ${r.link}`)] : []),
    ...(owed.length ? [`OWED TO CLIENTS (${owed.length}${owedOverdue.length ? `, ${owedOverdue.length} overdue` : ""}). Most urgent first:`, ...owed.slice(0, OWED_MAX).map(owedLine), ...(owed.length > OWED_MAX ? [`+ ${owed.length - OWED_MAX} more`] : []), "Tick them off: https://rothmediaco.com/portal/admin/shoots"] : []),
    ...(open.length ? [`${open.length} open lead${open.length > 1 ? "s" : ""}${overdue.length ? `, ${overdue.length} overdue` : ""}. Hottest first:`, ...[...overdue, ...open.filter((l) => !l.overdue)].slice(0, 15).map(line)] : []),
  ].join("\n\n");
  const owedTag = owed.length ? `${owedOverdue.length ? `${owedOverdue.length} overdue to deliver` : `${owed.length} to deliver`}` : "";
  const baseSubject = bal.due.length
    ? `${bal.due.length} wedding balance${bal.due.length > 1 ? "s" : ""} to send${open.length ? ` · ${open.length} open lead${open.length > 1 ? "s" : ""}` : ""}`
    : overdue.length ? `${overdue.length} lead${overdue.length > 1 ? "s" : ""} overdue — ${open.length} open` : open.length ? `${open.length} open lead${open.length > 1 ? "s" : ""} today` : reviews.length ? "Partner review coming up" : gbpNudge.length ? "This week's Google post" : (bal.unclear.length || !owed.length) ? "A wedding balance needs a date check" : "";
  const notesTag = [notes.length ? `${notes.length} client note${notes.length > 1 ? "s" : ""} waiting` : "", fus.length ? `${fus.length} follow-up${fus.length > 1 ? "s" : ""} due` : ""].filter(Boolean).join(" · ");
  const planTag = planNews.length ? "A monthly plan changed" : "";
  const taxTag = taxNews.length ? "Tax money to put away" : "";
  const subject = [planTag, taxTag, notesTag, baseSubject, owedTag].filter(Boolean).join(" · ");

  let sent = false;
  if (!dry && resendConfigured) {
    try {
      await sendEmail({
        to: LEAD_ALERT_TO,
        subject,
        text: body,
        html: wrapHtml({ body, cta: { label: "Open the Inbox", href: "https://rothmediaco.com/portal/admin/inbox" } }),
      });
      sent = true;
    } catch {}
  }
  return NextResponse.json({ ok: true, dry, open: open.length, overdue: overdue.length, balances: bal.due.length, unclearDates: bal.unclear.length, owed: owed.length, sent, ...(dry ? { body } : {}) });
}
