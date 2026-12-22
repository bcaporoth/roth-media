// A bill paid outside the site: a check, cash, Venmo. Brandon taps Mark paid on
// the client page and says how, the check number and the day it came in
// (2026-12-21, Croft Lumber paying by check). Stored on agreements.paid_method,
// paid_ref and paid_at (supabase/paid-by-hand.sql).

export const PAY_METHODS = { check: "Check", cash: "Cash", venmo: "Venmo", zelle: "Zelle", other: "Other" };

const shortDate = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

// "Check #1042", "Cash", "Venmo · @croft" — or "" when nothing was saved.
export function paidHow(a) {
  const m = PAY_METHODS[a?.paid_method];
  if (!m) return "";
  const ref = String(a.paid_ref || "").trim();
  if (!ref) return m;
  return a.paid_method === "check" ? `${m} #${ref.replace(/^#/, "")}` : `${m} · ${ref}`;
}

// "Paid by check #1042 · Jan 5, 2027" for the bill row.
export function paidLine(a) {
  if (!a?.paid_at) return "";
  const how = paidHow(a);
  return `${how ? `Paid by ${how.charAt(0).toLowerCase()}${how.slice(1)}` : "Paid"} · ${shortDate(a.paid_at)}`;
}

// The day typed in (YYYY-MM-DD) as noon in New York, so it never slips a day.
// Empty means today. Returns null when the day isn't believable.
export function receivedAt(day, now = new Date()) {
  if (!day) return now.toISOString();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const t = new Date(`${day}T12:00:00-05:00`);
  if (Number.isNaN(t.getTime())) return null;
  if (t.getTime() > now.getTime() + 36 * 3600 * 1000) return null; // not in the future
  if (t.getTime() < now.getTime() - 400 * 24 * 3600 * 1000) return null; // not over a year back
  return t.toISOString();
}

// Until supabase/paid-by-hand.sql has run, the two new columns aren't there.
// Read with them, and if the database says no, read again without them.
export const missingPaidCols = (error) => Boolean(error) && /paid_method|paid_ref/i.test(String(error.message || ""));
export async function selectPaid(make, cols) {
  const r = await make(`${cols}, paid_method, paid_ref`);
  return missingPaidCols(r.error) ? make(cols) : r;
}
