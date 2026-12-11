// "Save my 33%" (2026-12-11, Brandon: "tell me how much I should put away for
// taxes, like my 33%, and whether or not I've actually put that 33% away… a
// little button… don't have to calculate any of that myself").
// The 33% is HIS number, not tax advice. It is taken from what really landed:
// the month's payments minus Stripe's fees. What he has put away is only what
// he tapped the button for; Studio cannot see his bank and never moves money.
// Stored on the plate row: utm.tax = { "2026-12": cents put away }.

export const TAX_RATE = 0.33;
export const TAX_PCT = "33%";

export const taxUsd = (cents) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export function taxFor({ paidCents = 0, fees = 0, savedCents = 0 }) {
  const base = Math.max(0, Math.round(paidCents) - Math.max(0, Math.round(fees || 0)));
  const need = Math.round(base * TAX_RATE);
  const saved = Math.max(0, Math.round(savedCents || 0));
  return { base, need, saved, todo: Math.max(0, need - saved), done: need > 0 && saved >= need };
}

// One line for the morning email, or "" when there is nothing to move.
export function taxEmailLine(label, t) {
  if (t.todo <= 0) return "";
  const already = t.saved ? `, less the ${taxUsd(t.saved)} already put away` : "";
  return `${label}: put ${taxUsd(t.todo)} into your tax savings. That is ${TAX_PCT} of the ${taxUsd(t.base)} that came in${already}.`;
}
