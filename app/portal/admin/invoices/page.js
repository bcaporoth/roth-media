import PortalNav from "../../../../components/PortalNav";
import StudioShell from "../../../../components/StudioShell";
import StudioFooter from "../../../../components/StudioFooter";
import InvoiceBoard from "../../../../components/InvoiceBoard";
import InvoiceSheet from "../../../../components/InvoiceSheet";
import PaperSteps from "../../../../components/PaperSteps";
import { requireAdminPage } from "../../../../lib/admin-guard";
import { billEdit, billLines, money, offerExpired, paperTitle, shootOf, signOnly } from "../../../../lib/agreements";
import { isNoEmail } from "../../../../lib/no-email";
import { paidLine } from "../../../../lib/paid-by-hand";
import { invoiceState, paperSteps, proposalSteps } from "../../../../lib/paper-history";
import { invoiceNumber, isInvoice } from "../../../../lib/paper-pdf";
import { billIdOf } from "../../../../lib/proposal";
import { packageName, quoteExpired, quoteTotals } from "../../../../lib/quotes";
import { listQuotes } from "../../../../lib/quotes-server";
import { newLeadCount } from "../../../../lib/studio-data";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import "./invoices.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoices — Studio", robots: { index: false } };

const day = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
const MAX = 300;

function agreementState(r) {
  if (r.status === "paid") return { tone: "done", label: r.kind === "plan" ? "Signed, plan started" : "Signed and paid" };
  if (r.status === "signed") return signOnly(r.kind) ? { tone: "done", label: "Signed" } : { tone: "wait", label: "Signed, not paid yet" };
  return offerExpired(r) ? { tone: "", label: "Expired" } : { tone: "", label: "Not signed yet" };
}

// Studio → Billing → Invoices (2026-12-23, Brandon: "make my viewing and dishing
// out these very easy also let me easily see the details of the invoices").
// ?open=<id> opens one · ?client=<client id> starts a new one for them.
export default async function InvoicesPage({ searchParams }) {
  const user = await requireAdminPage();
  const sp = await searchParams;
  const db = supabaseAdmin();
  const [newCount, papers, quotes, roster] = await Promise.all([
    newLeadCount(),
    db.from("agreements").select("*").neq("status", "void").order("created_at", { ascending: false }).limit(MAX),
    listQuotes(db).catch(() => []),
    db.from("clients").select("id, name, email, phone").order("name", { ascending: true }).limit(1000).then((r) => r.data || [], () => []),
  ]);
  const rows = papers.data || [];
  const byEmail = new Map(roster.map((c) => [String(c.email || "").toLowerCase(), c]));
  const byPaper = new Map(quotes.flatMap((q) => [billIdOf(q), q.agreementId].filter(Boolean).map((id) => [id, q])));
  const tokenOf = new Map(rows.map((r) => [r.id, r.token]));
  const businessOf = {};
  for (const r of rows) { const e = r.client_email.toLowerCase(); if (r.business && !businessOf[e]) businessOf[e] = r.business; }

  const items = rows.map((r) => {
    const invoice = isInvoice(r), q = byPaper.get(r.id) || null;
    const fromProposal = invoice && q && q.status !== "void";
    const paid = r.status === "paid", state = invoice ? invoiceState(r, q) : agreementState(r);
    const what = invoice ? billLines(r).title : paperTitle(r);
    return {
      id: r.id, at: r.created_at, invoice, paid, signed: Boolean(r.signed_at) || ["signed", "paid"].includes(r.status), state, what, token: r.token,
      who: r.business || r.client_name, name: r.client_name, email: isNoEmail(r.client_email) ? "" : r.client_email, phone: r.client_phone || byEmail.get(r.client_email.toLowerCase())?.phone || "",
      number: invoice ? invoiceNumber(r) : "", made: day(r.created_at), paidLine: paid ? paidLine(r) : "",
      cents: paid ? r.paid_cents || r.amount_cents : r.amount_cents,
      amount: signOnly(r.kind) && !invoice ? "" : money(paid ? r.paid_cents || r.amount_cents : r.amount_cents) + (r.kind === "plan" ? " a month" : ""),
      href: fromProposal ? `/q/${q.token}` : `/sign/${r.token}`,
      quote: fromProposal && ["signed", "paid"].includes(q.status) ? q.id : "", // emails the invoice and the signed agreement together
      both: Boolean(fromProposal && q.agreementId),
      agreement: fromProposal && q.agreementId ? tokenOf.get(q.agreementId) || q.agreementToken || "" : "",
      expired: !invoice && offerExpired(r),
      clientId: byEmail.get(r.client_email.toLowerCase())?.id || "",
      shoot: invoice ? shootOf(r) : null,
      edit: r.kind === "invoice" && !paid && !fromProposal ? { ...billEdit(r), business: r.business || "" } : null,
      sheet: invoice ? <InvoiceSheet row={r} /> : null,
      steps: <PaperSteps steps={paperSteps(r, q)} title="What has happened so far" />,
    };
  });
  // Proposals not signed yet. Once signed, their agreement and invoice are in the list instead.
  for (const q of quotes) {
    if (q.status !== "sent" || quoteExpired(q)) continue;
    const c = byEmail.get(String(q.email || "").toLowerCase());
    const totals = (q.options || []).map((o) => quoteTotals(o, q).total);
    items.push({
      id: q.id, at: q.sentAt || q.createdAt, proposal: true, invoice: false, paid: false, signed: false,
      state: q.viewedAt ? { tone: "wait", label: "Opened, not signed yet" } : { tone: "", label: "Not opened yet" },
      what: `Proposal: ${(q.options || []).map(packageName).join(" or ")}`, token: "", number: "", paidLine: "", cents: 0,
      who: q.business || q.name, name: q.name, email: isNoEmail(q.email) ? "" : q.email, phone: q.phone || c?.phone || "",
      made: day(q.sentAt || q.createdAt), amount: [...new Set(totals)].map((t) => money(t * 100)).join(" or "),
      href: `/q/${q.token}`, quote: q.id, both: false, agreement: "", expired: false, clientId: c?.id || "", sheet: null,
      steps: <PaperSteps steps={proposalSteps(q)} title="What has happened so far" />,
    });
  }
  items.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const clients = roster.map((c) => ({ ...c, noEmail: isNoEmail(c.email), business: businessOf[String(c.email || "").toLowerCase()] || "" }));
  const tracks = !rows.length || Array.isArray(rows[0].history);

  return (
    <>
      <PortalNav email={user.email} isAdmin active="admin" />
      <StudioShell active="invoices" newCount={newCount} kick="Studio · Billing" title="Invoices">
        {papers.error && <p className="cform-error">Couldn&apos;t load your invoices. Reload the page to try again.</p>}
        <InvoiceBoard items={items} clients={clients} openId={String(sp?.open || "")} clientId={String(sp?.client || "")} />
        {!tracks && <p className="inbox-hint">The dates an invoice was emailed and opened show here once <code>supabase/invoice-history.sql</code> has run.</p>}
        {rows.length === MAX && <p className="inbox-hint">Showing the newest {MAX}. Older ones are on each client&apos;s page.</p>}
      </StudioShell>
      <StudioFooter />
    </>
  );
}
