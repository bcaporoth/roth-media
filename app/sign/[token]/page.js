import { notFound, redirect } from "next/navigation";
import InvoiceSheet from "../../../components/InvoiceSheet";
import LegalPage from "../../../components/LegalPage";
import AgreementSign from "../../../components/AgreementSign";
import PaperButtons from "../../../components/PaperButtons";
import PaperSteps from "../../../components/PaperSteps";
import SeenPing from "../../../components/SeenPing";
import AgreementText from "../../../components/AgreementText";
import { adminConfigured, supabaseAdmin } from "../../../lib/supabase-admin";
import { stripe, stripeConfigured } from "../../../lib/stripe";
import { getQuoteByBill } from "../../../lib/quotes-server";
import { recordBooking } from "../../../lib/booking";
import { isInvoice } from "../../../lib/paper-pdf";
import { galleryForBill } from "../../../lib/gallery-sale";
import { realEmail } from "../../../lib/no-email";
import { resendConfigured } from "../../../lib/resend";
import { paperSteps } from "../../../lib/paper-history";
import { paidHow } from "../../../lib/paid-by-hand";
import { AGREEMENT_KINDS, COMPANY, OFFER_DAYS, agreementText, billFor, isUpkeepPlan, money, offerDate, offerExpired, offerExpiry, signOnly } from "../../../lib/agreements";

export const metadata = { title: "Sign & pay", robots: { index: false } };
export const dynamic = "force-dynamic";

// A private link Brandon sends one client: the agreement, a typed
// signature, and Stripe checkout for this month's amount — one page.
export default async function SignPage({ params, searchParams }) {
  const { token } = await params;
  const sp = await searchParams;
  if (!adminConfigured || !/^[A-Za-z0-9_-]{8,40}$/.test(String(token || ""))) notFound();
  const db = supabaseAdmin();
  let { data: row } = await db.from("agreements").select("*").eq("token", token).maybeSingle();
  if (!row || row.status === "void") notFound();

  // A bill made by a proposal lives on that proposal's page (step 3 of 4).
  if (row.kind === "invoice") {
    const q = await getQuoteByBill(db, row.id).catch(() => null);
    if (q && !["void", "deleted"].includes(q.status)) redirect(`/q/${q.token}`);
  }

  // Back from Stripe: confirm with Stripe itself, never the URL.
  const s = String(sp?.s || "");
  if (row.status !== "paid" && stripeConfigured && /^cs_(live|test)_[A-Za-z0-9]+$/.test(s)) {
    try {
      const session = await stripe("GET", `/checkout/sessions/${s}`);
      if (session?.metadata?.agreement === String(row.id)) {
        await recordBooking(session);
        ({ data: row } = await db.from("agreements").select("*").eq("id", row.id).single());
      }
    } catch {}
  }

  const k = AGREEMENT_KINDS[row.kind] || AGREEMENT_KINDS.upkeep;
  const first = String(row.client_name || "").split(/\s+/)[0] || "Hi";
  const text = row.agreement_text || agreementText(row.kind, row);

  // An invoice that opens a gallery (lib/gallery-sale.js): send them straight there once it is paid.
  const album = row.kind === "invoice" ? await galleryForBill(db, row.id) : null;

  const paper = <><PaperButtons token={token} what={isInvoice(row) ? (row.status === "paid" ? "paid invoice" : "invoice") : "agreement"} email={resendConfigured ? realEmail(row.client_email) : ""} />{row.kind === "invoice" && <PaperSteps steps={paperSteps(row, null, { client: true })} />}<SeenPing token={token} /></>;

  // The upkeep that came with a website build: started on its own, first charge
  // a month later (lib/booking.js). What they signed is under it.
  if (isUpkeepPlan(row)) {
    return (
      <LegalPage kick="Website upkeep" title={`${first}, your website upkeep.`} updated="" plain>
        <div className="mx-done" role="status">
          <p className="mx-done-title">{money(row.amount_cents)} a month, on your card.</p>
          <p>Change your card or stop any time at <a href="/billing">rothmediaco.com/billing</a>. This is what you signed:</p>
        </div>
        {paper}
        <AgreementText text={text} />
      </LegalPage>
    );
  }

  if (row.status === "paid") {
    return (
      <LegalPage kick={k.title} title={`${first}, you're all set.`} updated="" plain>
        <div className="mx-done" role="status">
          <p className="mx-done-title">{money(row.paid_cents || row.amount_cents)} paid{row.kind === "plan" ? " for your first month" : billFor(row) ? ` for ${billFor(row)}` : ""}. Thank you!</p>
          <p>{paidHow(row) ? "" : realEmail(row.client_email) ? `A receipt is on its way to ${row.client_email}. ` : "Your receipt goes to the email you typed at checkout. "}{row.kind === "plan" ? `Your plan is on. ${money(row.amount_cents)} is charged to the same card automatically each month, and you get a receipt every time. Update your card at rothmediaco.com/billing. Next, we set your first shoot date.` : row.kind === "shoot" ? "Your date is locked. I'll text before the shoot to confirm the plan — have the people and the space ready at the start time and we're golden." : row.kind === "invoice" ? "" : "Send your changes any time — text or email, one batch at a time, with the final words and files."}</p>
          {album && (
            <>
              <p>Everything in &ldquo;{album.title}&rdquo; is unlocked. It&apos;s yours to save.</p>
              <p className="mx-done-go"><a className="cx-btn cx-btn--light cx-btn--xl cx-btn--block" href={`/g/${album.share_token}#grid`}>Get my files</a></p>
            </>
          )}
        </div>
        {row.kind === "invoice" && <InvoiceSheet row={row} />}
        {paper}
      </LegalPage>
    );
  }

  if (signOnly(row.kind) && row.status === "signed") {
    return (
      <LegalPage kick={k.title} title={`${first}, you're all set.`} updated="" plain>
        <div className="mx-done" role="status">
          <p className="mx-done-title">Signed by {row.signed_name} on {new Date(row.signed_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" })}. Thank you!</p>
          <p>{row.kind === "job" ? "Your bill is separate. " : "There is nothing to pay here. "}This is what you signed:</p>
        </div>
        {paper}
        <AgreementText text={text} />
      </LegalPage>
    );
  }

  if (offerExpired(row)) {
    return (
      <LegalPage kick={k.title} title={`${first}, this proposal has expired.`} updated="" plain>
        <div className="mx-done" role="status">
          <p className="mx-done-title">It was good for {OFFER_DAYS} days — through {offerDate(offerExpiry(row))}.</p>
          <p>The price and {row.kind === "shoot" ? "the date" : row.kind === "plan" ? "the plan" : "the terms"} came off the table after that. Still want to work together? Text Brandon at 845-549-4425 or reply to the email and he&apos;ll send a fresh one.</p>
        </div>
      </LegalPage>
    );
  }

  const title = row.kind === "general" ? `${first}, here's our working agreement.` : row.kind === "plan" ? `${first}, here's your monthly plan agreement.` : row.kind === "shoot" ? `${first}, here's your Content Day agreement.` : row.kind === "invoice" ? `${first}, here's your invoice.` : `${first}, here's your website upkeep agreement.`;
  const intro = album
    ? "Pay once by card, Apple Pay or Google Pay. Your files unlock right away and are yours to save."
    : row.kind === "invoice"
    ? `Pay by card, Apple Pay or Google Pay. Or print it and pay by check, made out to ${COMPANY}.`
    : row.sign_required && row.status !== "signed"
    ? row.kind === "general" ? `Take your time looking it over (about three minutes). When you're ready, type your name to sign. There is no price on this page and nothing to pay.` : row.kind === "plan" ? `Take your time looking it over (about three minutes). When you're ready, type your name to sign and pay the first month. After that, your card is charged automatically each month.` : row.kind === "shoot" ? `Take your time looking it over (about three minutes). When you're ready, type your name to sign and pay the package. That locks in your date.` : `Take your time looking it over (about two minutes). When you're ready, type your name to sign and pay this month's amount, all on this page.`
    : `You've already signed — this is this month's payment.`;

  return (
    <LegalPage kick={k.title} title={title} updated="" plain>
      <p className="cx-lede mx-pa-intro">{intro}</p>
      {album && <p className="cx-help mx-pa-back"><a href={`/g/${album.share_token}`}>← Back to the gallery</a></p>}
      <AgreementSign token={token} row={row} checkout={stripeConfigured}>
        {row.kind === "invoice" ? <InvoiceSheet row={row} /> : <AgreementText text={text} />}
      </AgreementSign>
      {paper}
    </LegalPage>
  );
}
