import Link from "next/link";
import PortalNav from "../../../../components/PortalNav";
import StudioShell from "../../../../components/StudioShell";
import StudioFooter from "../../../../components/StudioFooter";
import { requireAdminPage } from "../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { newLeadCount } from "../../../../lib/studio-data";
import { loadMoney } from "../../../../lib/money-page";
import { usd } from "../../../../lib/money-view";
import { loadPlateState } from "../../../../lib/plate-server";
import MoneyScore from "../../../../components/MoneyScore";
import TaxCard from "../../../../components/TaxCard";
import { taxFor } from "../../../../lib/tax-set-aside";

export const dynamic = "force-dynamic";
export const metadata = { title: "Income — Studio", robots: { index: false } };

const day = (ms) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const STATUS = { paid: "In your bank", in_transit: "On its way", pending: "On its way", failed: "Failed", canceled: "Cancelled" };

// Money (2026-12-11): what came in, what is still owed, what is on its way to
// the bank. It only reads; there is no button here that touches money.
export default async function MoneyPage({ searchParams }) {
  const user = await requireAdminPage();
  const sp = await searchParams;
  const which = sp?.m === "last" ? "last" : "this";
  const db = supabaseAdmin();
  const [newCount, m, state] = await Promise.all([newLeadCount().catch(() => 0), loadMoney(db, which), loadPlateState(db).catch(() => ({ goal: 0, tax: {} }))]);
  const tax = taxFor({ paidCents: m.paidCents, fees: m.fees, savedCents: state.tax?.[m.range.key] });
  return (
    <>
      <PortalNav email={user.email} isAdmin active="admin" />
      <StudioShell active="money-home" newCount={newCount} kick="Studio · Billing" title="Income">
        <div className="mny">
          <nav className="mny-months" aria-label="Which month">
            <Link href="/portal/admin/money" className={"achip" + (which === "this" ? " is-on" : "")} aria-current={which === "this" ? "page" : undefined}>This month</Link>
            <Link href="/portal/admin/money?m=last" className={"achip" + (which === "last" ? " is-on" : "")} aria-current={which === "last" ? "page" : undefined}>Last month</Link>
          </nav>

          {!m.stripeOk && (
            <p className="mny-warn" role="status">
              {m.stripeConfigured ? "Stripe did not answer just now, so this shows only what Studio wrote down. Try again in a minute." : "Stripe is not connected on this computer, so this shows only what Studio wrote down."}
            </p>
          )}

          <MoneyScore paidCents={m.paidCents} goalCents={state.goal || 0} prevCents={m.prevCents} prevName={m.prevName} month={m.range.label.split(" ")[0]} isThis={m.range.isThis} daysLeft={m.daysLeft} wins={m.paid.length} fees={m.fees || 0} />

          <TaxCard month={m.range.label.split(" ")[0]} monthKey={m.range.key} base={tax.base} need={tax.need} saved={tax.saved} todo={tax.todo} />

          <ul className="mny-top">
            <li className="mny-big is-owed">
              <span className="mny-big-k">Owed to you now</span>
              <strong>{usd(m.owedCents)}</strong>
              <span className="mny-big-s">
                {m.owed.length === 0 ? "Nobody is late or waiting" : `${m.owed.length} open`}
                {m.laterCents > 0 ? ` · ${usd(m.laterCents)} more comes later` : ""}
              </span>
            </li>
            <li className="mny-big is-way">
              <span className="mny-big-k">On its way to your bank</span>
              <strong>{m.stripeOk ? usd(m.onWayCents) : "?"}</strong>
              <span className="mny-big-s">
                {!m.stripeOk ? "Needs Stripe" : m.moving.length ? `${usd(m.moving[0].cents)} lands ${day(m.moving[0].at)}` : m.onWayCents > 0 ? "Stripe sends it on its next deposit" : "Nothing waiting"}
              </span>
            </li>
          </ul>

          <section className="mny-sec" aria-labelledby="mny-paid">
            <h2 id="mny-paid" className="mny-h">Paid in {m.range.label}</h2>
            {m.paid.length === 0 && <p className="today-empty">No payments {m.range.isThis ? "yet this month" : "that month"}.</p>}
            <ul className="mny-list">
              {m.paid.map((r) => (
                <li key={r.id} className="mny-row">
                  <span className="mny-when">{day(r.at)}</span>
                  <span className="mny-who"><strong>{r.name}</strong>{r.what ? <em>{r.what}</em> : null}</span>
                  <span className={"mny-tag" + (r.how === "hand" ? " is-hand" : "")}>{r.how === "hand" ? (r.by ? `${r.by} · marked paid by you` : "Marked paid by you") : r.refunded ? `Card · ${usd(r.refunded)} refunded` : "Card"}</span>
                  <span className="mny-amt is-win">+{usd(r.cents)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="mny-sec" aria-labelledby="mny-owed">
            <h2 id="mny-owed" className="mny-h">Owed to you now</h2>
            {m.owed.length === 0 && <p className="today-empty">Nobody is late or waiting.</p>}
            <ul className="mny-list">
              {m.owed.map((r) => (
                <li key={r.id} className="mny-row">
                  <span className="mny-who">
                    <strong>{r.clientId ? <Link href={`/portal/admin/clients/${r.clientId}#money`}>{r.name}</Link> : r.name}</strong>
                    <em>{[r.what, r.note].filter(Boolean).join(" · ")}</em>
                  </span>
                  <span className="mny-amt">{usd(r.cents)}</span>
                </li>
              ))}
            </ul>
          </section>

          {m.later.length > 0 && (
            <section className="mny-sec" aria-labelledby="mny-later">
              <h2 id="mny-later" className="mny-h">Coming later · {usd(m.laterCents)}</h2>
              <p className="today-empty">Booked, and not due yet. A balance is due 14 days before the date. It moves up to &ldquo;Owed to you now&rdquo; on that day.</p>
              <ul className="mny-list">
                {m.later.map((r) => (
                <li key={r.id} className="mny-row">
                    <span className="mny-who">
                      <strong>{r.clientId ? <Link href={`/portal/admin/clients/${r.clientId}#money`}>{r.name}</Link> : r.name}</strong>
                      <em>{[r.what, r.note].filter(Boolean).join(" · ")}</em>
                    </span>
                    <span className="mny-amt">{usd(r.cents)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {m.stripeOk && (
            <section className="mny-sec" aria-labelledby="mny-bank">
              <h2 id="mny-bank" className="mny-h">Deposits to your bank</h2>
              {m.deposits.length === 0 && <p className="today-empty">No deposits yet.</p>}
              <ul className="mny-list">
                {m.deposits.map((p) => (
                  <li key={p.id} className="mny-row">
                    <span className="mny-when">{day(p.at)}</span>
                    <span className="mny-who"><strong>{STATUS[p.status] || p.status}</strong></span>
                    <span className="mny-amt">{usd(p.cents)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="mny-foot">This page only looks. It cannot charge, refund or move money. To send a bill, open the client and use Quotes &amp; payments.</p>
        </div>
      </StudioShell>
      <StudioFooter />
    </>
  );
}
