import PortalNav from "../../../../components/PortalNav";
import StudioShell from "../../../../components/StudioShell";
import StudioFooter from "../../../../components/StudioFooter";
import CopyChip from "../../../../components/CopyChip";
import { requireAdminPage } from "../../../../lib/admin-guard";
import { newLeadCount } from "../../../../lib/studio-data";
import { OPEN_AMOUNT_LINK, RETAINER_RATE, payablePackages } from "../../../../lib/payments";
import { money } from "../../../../lib/packages";
import Link from "next/link";
import BalanceList from "../../../../components/BalanceList";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { BOOKING_COLS, splitBookings, usd } from "../../../../lib/money-view";
import { listReferrals } from "../../../../lib/referrals";
import AgreementSender from "../../../../components/AgreementSender";
import { stripe, stripeConfigured } from "../../../../lib/stripe";
import { PLANS } from "../../../../lib/plans";
import { isNoEmail } from "../../../../lib/no-email";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Payments — Command Center",
  robots: { index: false },
};

// A started monthly plan's live state, straight from Stripe.
const shortDate = (sec) => new Date(sec * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
async function planLive(subId) {
  try {
    const sub = await stripe("GET", `/subscriptions/${subId}`);
    const end = sub.current_period_end || sub.items?.data?.[0]?.current_period_end;
    if (sub.status === "canceled") return "Stopped";
    if (sub.status === "past_due" || sub.status === "unpaid") return "Card failed — payment overdue";
    if (sub.cancel_at_period_end && end) return `Active — stopping ${shortDate(end)}`;
    if (sub.status === "active" && end) return `Active — next charge ${shortDate(end)}`;
    return sub.status ? `Stripe says: ${sub.status}` : "";
  } catch { return ""; }
}

export default async function PayAdminPage({ searchParams }) {
  const user = await requireAdminPage();
  const sp = await searchParams;
  const newCount = await newLeadCount();
  const pkgs = payablePackages();
  const live = pkgs.filter((p) => p.link).length + (OPEN_AMOUNT_LINK ? 1 : 0);
  // Who owes what: every booking paid through the site (Stripe checkout writes
  // the `bookings` table — lib/booking.js). Tolerant: before supabase/bookings.sql
  // has been run the rest of this page still works.
  const db = supabaseAdmin();
  let bookingRows = [];
  let bookingsOk = true;
  try {
    const { data, error } = await db.from("bookings").select(BOOKING_COLS).order("created_at", { ascending: false }).limit(500);
    if (error) bookingsOk = false;
    else bookingRows = data || [];
  } catch { bookingsOk = false; }
  const { owing, settled, owedCents } = splitBookings(bookingRows);
  const referrals = await listReferrals(db);
  // Agreements + custom invoices sent one client at a time (lib/agreements.js).
  let agreements = []; let agreementsOk = true;
  try {
    const { data, error } = await db.from("agreements").select("id, created_at, token, kind, client_name, client_email, business, amount_cents, period, status, payment_intent").order("created_at", { ascending: false }).limit(50);
    if (error) agreementsOk = false;
    else agreements = await Promise.all((data || []).map(async ({ payment_intent, ...r }) => {
      // A started plan keeps its Stripe subscription id in payment_intent (lib/booking.js).
      const sub = r.kind === "plan" && /^sub_/.test(payment_intent || "") ? payment_intent : "";
      return { ...r, url: `https://rothmediaco.com/sign/${r.token}`, ...(sub ? { sub, live: stripeConfigured ? await planLive(sub) : "" } : {}) };
    }));
  } catch { agreementsOk = false; }
  // ?plan_from=<inbox row>: a plan request from the homepage, ready to send.
  let planPrefill = null;
  const from = String(sp?.plan_from || "");
  if (/^[0-9a-f-]{36}$/.test(from)) {
    try {
      const { data: lead } = await db.from("submissions").select("name, email, phone, fields").eq("id", from).maybeSingle();
      if (lead) {
        const f = Array.isArray(lead.fields) ? lead.fields : [];
        const get = (k) => String((f.find(([x]) => x === k) || [])[1] || "");
        const tier = PLANS.find((p) => get("monthly plan").startsWith(p.name + ","));
        planPrefill = { name: lead.name || "", email: lead.email || "", phone: lead.phone || "", business: get("business"), plan: tier?.id || "", adsOn: /^yes/i.test(get("ads add-on")) };
      }
    } catch {}
  }
  // ?client=<client id> (a client's Forms tab → "+ Send an agreement"):
  // their name, email and phone are already in.
  const forClient = String(sp?.client || "");
  if (!planPrefill && /^[0-9a-f-]{36}$/.test(forClient)) {
    try {
      const { data: cl } = await db.from("clients").select("name, email, phone").eq("id", forClient).maybeSingle();
      if (cl) planPrefill = { name: cl.name || "", email: isNoEmail(cl.email) ? "" : cl.email || "", phone: cl.phone || "", business: "", plan: "", adsOn: false };
    } catch {}
  }
  const shortDay = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  // Link each one to its client profile when they're on the roster.
  const profiles = {};
  const emails = [...new Set(bookingRows.map((b) => String(b.email || "").toLowerCase()).filter(Boolean))];
  if (emails.length) {
    try {
      const { data } = await db.from("clients").select("id, email").in("email", emails.slice(0, 500));
      for (const c of data || []) profiles[String(c.email).toLowerCase()] = c.id;
    } catch {}
  }

  return (
    <>
      <PortalNav email={user.email} isAdmin active="admin" />
      <StudioShell active="pay" newCount={newCount} kick="Command Center" title="Payments">
        <div className="atoolbar">
          <a className="abtn" href="https://dashboard.stripe.com/payments" target="_blank" rel="noreferrer">
            Stripe payments ↗
          </a>
          <a className="abtn abtn-ghost" href="https://dashboard.stripe.com/payment-links" target="_blank" rel="noreferrer">
            Payment links ↗
          </a>
          <a className="abtn abtn-ghost" href="https://dashboard.stripe.com/invoices/create" target="_blank" rel="noreferrer">
            New invoice ↗
          </a>
          <a className="abtn abtn-ghost" href="/pay" target="_blank" rel="noreferrer">
            Your pay page ↗
          </a>
        </div>

        <section className="psection">
          <h2>Who owes what</h2>
          {!bookingsOk ? (
            <p className="sm-sqlhint">Bookings aren&apos;t set up yet — run <code>supabase/bookings.sql</code> once in the Supabase SQL editor and everyone who pays through the site shows up here with what they still owe.</p>
          ) : owing.length === 0 ? (
            <p className="inbox-hint">{bookingRows.length ? "Nobody owes a balance right now." : "No bookings paid through the site yet. When someone books, they show up here with what they still owe."}</p>
          ) : (
            <>
              <p className="sm-total"><b>{usd(owedCents)}</b> still to come from {owing.length} booking{owing.length === 1 ? "" : "s"}.</p>
              <p className="inbox-hint">Balances are due 14 days before the date. Copy the link and send it yourself — nothing here messages a client for you. It&apos;s the same link your morning email gives you.</p>
              <BalanceList rows={owing} profiles={profiles} />
            </>
          )}
          {settled.length > 0 && (
            <details className="st-more">
              <summary>Settled <em>{settled.length} booking{settled.length === 1 ? "" : "s"} paid in full{settled.some((v) => v.state === "closed") ? ", refunded or cancelled" : ""}</em></summary>
              <div className="st-more-body">
                <BalanceList rows={settled.slice(0, 100)} profiles={profiles} />
              </div>
            </details>
          )}
        </section>

        <section className="psection" id="agreement">
          <h2>Send an agreement</h2>
          <p className="inbox-hint"><b>Monthly plan:</b> pick the tier, send the link. They read it, type their name, and pay the first month. After that Stripe charges their card every month by itself, and the row below shows the next charge. <b>Website upkeep or an invoice:</b> your amount, one link, paid once.</p>
          {!agreementsOk ? (
            <p className="sm-sqlhint">Run <code>supabase/agreements.sql</code> once in the Supabase SQL editor and this switches on.</p>
          ) : (
            <AgreementSender recent={agreements} prefill={planPrefill} key={from || forClient || "new"} />
          )}
        </section>

        <section className="psection">
          <h2>Give $100, get $100</h2>
          <p className="inbox-hint">Every client gets a FRIEND code on their booked page and in your confirmation text. A friend books with it → $100 off for them, $100 for the referrer (off an open balance, or a THANKS credit for next time). Credits are codes too — they type them in the promo box.</p>
          {!referrals.ready ? (
            <p className="inbox-hint">Run <code>supabase/referrals.sql</code> once (it&apos;s in 00-all.sql too) and the codes switch on.</p>
          ) : referrals.rows.length === 0 ? (
            <p className="inbox-hint">No referrals yet.</p>
          ) : (
            <div className="ltable-wrap">
              <table className="idet-fields stable">
                <thead><tr><th>When</th><td>Referred by</td><td>Who booked</td><td>Their thank-you</td></tr></thead>
                <tbody>
                  {referrals.rows.map((r) => (
                    <tr key={r.id}>
                      <th scope="row">{shortDay(r.created_at)}</th>
                      <td>{r.referrer_name || r.referrer_email}<br /><small>{r.code}</small></td>
                      <td>{r.referred_name || r.referred_email}</td>
                      <td>{r.reward === "balance" ? "$100 off their balance" : `$100 credit · ${r.reward_code}${r.used_at ? " · used" : ""}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <h2>Pay links</h2>
        <p className="inbox-hint">
          {live} of {pkgs.length + 1} pay buttons are live. Retainer = {Math.round(RETAINER_RATE * 100)}% of the
          package. Text a client the link below, or send them to rothmediaco.com/pay.
        </p>

        <ul className="paylist">
          {pkgs.map((p) => (
            <li key={p.key}>
              <span>
                <strong>{p.name}</strong>
                <em>
                  {money(p.retainer)} retainer · {money(p.price)} total
                </em>
              </span>
              {p.link ? (
                <CopyChip text={p.link} label="Copy pay link" />
              ) : (
                <span className="itag itag-new">link not set</span>
              )}
            </li>
          ))}
          <li>
            <span>
              <strong>Balance / invoice</strong>
              <em>Client types the amount</em>
            </span>
            {OPEN_AMOUNT_LINK ? (
              <CopyChip text={OPEN_AMOUNT_LINK} label="Copy pay link" />
            ) : (
              <span className="itag itag-new">link not set</span>
            )}
          </li>
        </ul>

        <p className="inbox-hint" style={{ marginTop: "1.2rem" }}>
          Partner closing fees and event charges are on the <Link href="/portal/admin/partners">Partners tab →</Link>
        </p>
      </StudioShell>
      <StudioFooter />
    </>
  );
}
