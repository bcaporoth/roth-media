import { notFound, redirect } from "next/navigation";
import InvoiceSheet from "../../../components/InvoiceSheet";
import LegalPage from "../../../components/LegalPage";
import { isAdminRequest } from "../../../lib/admin-guard";
import QuoteOffer from "../../../components/QuoteOffer";
import QuotePay from "../../../components/QuotePay";
import PaperButtons from "../../../components/PaperButtons";
import PaperSteps from "../../../components/PaperSteps";
import SeenPing from "../../../components/SeenPing";
import StepBar from "../../../components/StepBar";
import { adminConfigured, supabaseAdmin } from "../../../lib/supabase-admin";
import { stripe, stripeConfigured } from "../../../lib/stripe";
import { resendConfigured } from "../../../lib/resend";
import { recordBooking } from "../../../lib/booking";
import { getQuoteByToken, patchQuote } from "../../../lib/quotes-server";
import { aboutTime, lineFull, lineInfo, money, quoteTotals, quoteExpired, quoteExpiry, siteKind, QUOTE_DAYS } from "../../../lib/quotes";
import { paperSteps } from "../../../lib/paper-history";
import { billIdOf } from "../../../lib/proposal";
import { COMPANY, UPKEEP_AFTER } from "../../../lib/agreements";
import { EMAIL } from "../../../lib/site";
import "../../theme/walkin.css";
import "../../theme/proposal.css";

export const metadata = { title: "Your proposal", robots: { index: false } };
export const dynamic = "force-dynamic";

const longDay = (d) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "America/New_York" });

// A private link Brandon sends one client (Studio → Billing → Proposals), in
// four numbered steps (lib/proposal.js): read it, sign, pay, booked. The page
// opens on whatever step they are on, so the same link works all the way.
export default async function QuotePage({ params, searchParams }) {
  const { token } = await params;
  const sp = await searchParams;
  if (!adminConfigured) notFound();
  const db = supabaseAdmin();
  let q = await getQuoteByToken(db, token);
  let justPaid = false;
  if (!q || q.status === "void" || q.status === "deleted") notFound();

  // Back from Stripe: confirm with Stripe itself, never the URL.
  const s = String(sp?.s || "");
  if (q.status !== "paid" && stripeConfigured && /^cs_(live|test)_[A-Za-z0-9]+$/.test(s)) {
    try {
      const session = await stripe("GET", `/checkout/sessions/${s}`);
      if (session?.metadata?.quote === String(q.id)) {
        justPaid = Boolean((await recordBooking(session)).ok);
      }
    } catch {}
  }
  // Load the page again rather than re-reading here: the same read twice in one
  // render gives back the first (unpaid) answer.
  if (justPaid) redirect(`/q/${token}`);
  // First time the client opens it (not Brandon checking from Studio).
  if (!q.viewedAt && q.status === "sent" && !(await isAdminRequest())) {
    try { q = await patchQuote(db, q.id, { viewedAt: new Date().toISOString() }); } catch {}
  }

  const first = String(q.name || "").trim().split(/\s+/)[0] || "Hi";
  const kick = `Proposal${q.business ? ` · ${q.business}` : ""}`;
  const opt = (q.options || [])[q.picked] || null;
  const signedLink = q.agreementToken ? <a href={`/sign/${q.agreementToken}`}>Read what you signed</a> : null;

  const mailTo = resendConfigured ? q.email : "";
  const agreementPaper = q.agreementToken ? <PaperButtons token={q.agreementToken} what="signed agreement" email={mailTo} /> : null;
  const loadBill = async () => (billIdOf(q) ? (await db.from("agreements").select("*").eq("id", billIdOf(q)).maybeSingle()).data : null);

  if (q.status === "paid") {
    const bill = await loadBill();
    return (
      <LegalPage kick={kick} title={`${first}, you're booked.`} updated="" plain>
        <div className="pf">
          <StepBar now={4} done />
          <div className="mx-done" role="status">
            <p className="mx-done-title">{money(q.paid || q.total)} paid{q.paidBy === "check" ? " by check" : ""}. Thank you!</p>
            <p>{q.paidBy ? "" : `A receipt is on its way to ${q.email}. `}{q.when ? `${q.theirDate ? "Your date" : "Your date is locked in"}: ${q.when}. ` : ""}Next, Brandon gets in touch to {siteKind(opt) === "only" ? "get your website started" : q.theirDate ? "confirm the date and plan the shoot" : "plan the shoot"}.</p>
            {q.upkeep > 0 && <p>{q.upkeepOn ? `Website upkeep, ${money(q.upkeep)} a month, starts ${longDay(new Date(new Date(q.paidAt).getTime() + UPKEEP_AFTER * 86400000))} on the same card. Change your card or stop any time at rothmediaco.com/billing.` : `Website upkeep is ${money(q.upkeep)} a month. Brandon sends you a link for it.`}</p>}
            {opt && <ul className="qo-done-list">{opt.lines.map((l, i) => <li key={i}>{lineInfo(l).title}</li>)}</ul>}
          </div>
          {bill?.status === "paid" && <InvoiceSheet row={bill} />}
          {bill && <PaperButtons token={bill.token} what="paid invoice" email={mailTo} />}
          {agreementPaper}
          {bill && <><PaperSteps steps={paperSteps(bill, q, { client: true })} /><SeenPing token={bill.token} /></>}
          {signedLink && <p className="cx-help">{signedLink}</p>}
        </div>
      </LegalPage>
    );
  }

  if (q.status === "signed") {
    const bill = await loadBill();
    const open = bill && (bill.status === "sent" || bill.status === "signed");
    const byCheck = q.payBy === "check";
    return (
      <LegalPage kick={kick} title={byCheck ? `${first}, all that's left is your check.` : `${first}, you're signed. Here's your bill.`} updated="" plain>
        <div className="pf">
          <StepBar now={3} />
          {open ? (
            <>
              <InvoiceSheet row={bill} />
              {q.credit?.amount > 0 && <p className="cx-help">{q.credit.label}: {money(q.credit.amount)} off</p>}
              <QuotePay token={q.token} amount={money(bill.amount_cents / 100)} card={stripeConfigured} byCheck={byCheck} siteOnly={siteKind(opt) === "only"} upkeep={q.upkeep ? `Website upkeep, ${money(q.upkeep)} a month, starts by itself ${UPKEEP_AFTER} days after you pay, on the same card. Stop any time at rothmediaco.com/billing.` : ""} payTo={COMPANY} />
              <PaperButtons token={bill.token} what="invoice" email={mailTo} />
            </>
          ) : (
            <div className="mx-done" role="status"><p className="mx-done-title">{bill?.status === "paid" ? "This bill is paid. Thank you!" : "This bill was taken back."}</p><p>{bill?.status === "paid" ? "If this page doesn't move to Step 4, text" : "Text"} Brandon at 845-549-4425 and he&apos;ll sort it out.</p></div>
          )}
          {agreementPaper}
          {open && <><PaperSteps steps={paperSteps(bill, q, { client: true })} /><SeenPing token={bill.token} /></>}
          <p className="cx-help">Signed by {q.signedName}{q.signedAt ? ` on ${longDay(new Date(q.signedAt))}` : ""}. {signedLink}</p>
        </div>
      </LegalPage>
    );
  }

  if (quoteExpired(q)) {
    return (
      <LegalPage kick={kick} title={`${first}, this proposal has expired.`} updated="" plain>
        <div className="mx-done" role="status">
          <p className="mx-done-title">It was good for {QUOTE_DAYS} days, through {longDay(quoteExpiry(q))}.</p>
          <p>Still want to work together? Text Brandon at 845-549-4425 or email {EMAIL} and he&apos;ll send a fresh one.</p>
        </div>
      </LegalPage>
    );
  }

  // Everything the page needs, already priced on the server.
  const options = (q.options || []).map((o, i) => {
    const t = quoteTotals(o, { rate: q.rate });
    return { i, label: o.label, ready: o.ready || "", site: siteKind(o), words: o.words || "", total: t.total, onSite: t.shootMin ? aboutTime(t.shootMin) : "", lines: o.lines.map(lineFull), items: o.lines.map(lineInfo) };
  });
  return (
    <LegalPage kick={kick} title={`${first}, here's your proposal.`} updated="" plain>
      <QuoteOffer token={q.token} options={options} recommended={q.recommended ?? 0}
        proposal={q.proposal || ""} note={q.note || ""} when={q.when || ""} business={q.business || ""} name={q.name} heard={q.heard || ""} jobNotes={q.jobNotes || ""} dayDate={q.dayDate || ""} eventDate={q.eventDate || ""} goodThrough={longDay(quoteExpiry(q))} />
    </LegalPage>
  );
}
