import { notFound } from "next/navigation";
import LegalPage from "../../../components/LegalPage";
import PartnerSignup from "../../../components/PartnerSignup";
import PartnerAgreement from "../../../components/PartnerAgreement";
import { PARTNERS, PARTNERS_PARKED } from "../../../lib/partners";
import { stripeConfigured } from "../../../lib/stripe";

export const metadata = { title: PARTNERS_PARKED ? "Page not found" : "Partner plan — sign up", robots: { index: false } };
export const dynamic = "force-dynamic";

// A partner's private page: pick the plan, sign, pay — Brandon sends the link.
export default async function PartnerPage({ params, searchParams }) {
  if (PARTNERS_PARKED) notFound(); // switched off 2026-12-04, see lib/partners.js
  const { slug } = await params;
  const sp = await searchParams;
  const code = String(sp?.code || "").slice(0, 30);
  const p = PARTNERS[slug];
  if (!p) notFound();
  return (
    <LegalPage kick="Partner plan" title={`${p.first}, here’s your partner plan.`} updated="" plain>
      <p className="cx-lede mx-pa-intro">Pick what you want, read the agreement, sign, and pay — all on this page, in about five minutes. With your partner code, every price is {p.pct}% off the list price for your first {p.months || 3} months; then we sit down together, look at the results, and agree on what’s next. Switch plans or cancel with 30 days’ notice.</p>
      <PartnerSignup slug={slug} pct={p.pct} months={p.months || 3} checkout={stripeConfigured} initialCode={code}>
        <PartnerAgreement pct={p.pct} months={p.months || 3} />
      </PartnerSignup>
    </LegalPage>
  );
}
