// What a signed-in client has to sign, and what they already signed, for the
// Agreements tab on the business portal home (2026-11-18, Brandon: "so they
// can easily see where they need to sign off on stuff").
// Two places hold these: quotes Brandon sent (submissions, kind quote_offer,
// opened at /q/<token>) and agreements (the agreements table, /sign/<token>).
// A quote that was signed already made its own agreement row, so only quotes
// still waiting are listed from the quote side.
import { billFor, isUpkeepPlan, money, offerExpired, offerExpiry, paperTitle, signOnly } from "./agreements";
import { quoteExpired, quoteExpiry } from "./quotes";
import { stepText } from "./proposal";
import { BOOKING_COLS, bookingView, usd } from "./money-view";
import { parseEventDate } from "./balances";

const day = (d) => new Date(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });

export async function loadPortalAgreements(db, email) {
  const e = String(email || "").toLowerCase();
  if (!e) return [];
  const [ags, quotes, bookings] = await Promise.all([
    // day_id: the project it is filed under (supabase/projects-everywhere.sql);
    // read without it until that has run.
    (async () => {
      const q = (c) => db.from("agreements").select(c).ilike("client_email", e).neq("status", "void").order("created_at", { ascending: false }).limit(50);
      const cols = "id, created_at, token, kind, business, amount_cents, paid_cents, period, sign_required, status, signed_at, note";
      let r = await q(cols + ", day_id");
      if (r.error) r = await q(cols);
      return r.data || [];
    })().catch(() => []),
    db.from("submissions").select("id, created_at, utm").eq("kind", "quote_offer").ilike("email", e).order("created_at", { ascending: false }).limit(30).then((r) => r.data || [], () => []),
    db.from("bookings").select(BOOKING_COLS).ilike("email", e).order("created_at", { ascending: false }).limit(30).then((r) => r.data || [], () => []),
  ]);
  const out = [];

  // What is still left on something they booked through the site checkout (a
  // wedding's second half). 2026-12-04, Brandon saw Nichol's bills on her
  // portal but not Sara's $1,250: "Why is it that I can see Nichol Clark's
  // payments, but I can't see Sara Thistle's?" The button is the same balance
  // link he copies and sends (lib/money-view.js); it charges whatever is left.
  for (const b of bookings) {
    const v = bookingView(b);
    if (!v.owedCents || !v.link) continue;
    const date = parseEventDate(v.event);
    const dueOn = date ? new Date(date.getTime() - 14 * 86400000) : null;
    const left = usd(v.owedCents);
    out.push({
      key: "b" + v.id,
      kind: "invoice", amount: left, what: v.label, money: true,
      title: v.label,
      detail: [`${left} left of ${usd(v.totalCents)}`, dueOn ? `due ${day(dueOn)}` : "due 14 days before your date"].join(" · "),
      state: "todo",
      status: "Your balance",
      note: "",
      href: v.link.replace("https://rothmediaco.com", ""),
      go: "Pay",
      at: b.created_at,
    });
  }

  for (const row of quotes) {
    const q = row.utm || {};
    if (!q.token || ["signed", "paid", "deleted"].includes(q.status)) continue;
    const expired = quoteExpired(q);
    const until = quoteExpiry(q);
    const n = (q.options || []).length;
    out.push({
      key: "q" + row.id,
      id: row.id, type: "quote", day: q.day_id || null,
      kind: "quote", amount: "", what: "", money: true,
      title: `Proposal${q.business ? ` for ${q.business}` : ""}`,
      detail: `${n > 1 ? `${n} options to pick from` : "One option"} · sent ${day(q.sentAt || row.created_at)}`,
      state: expired ? "expired" : "todo",
      status: expired ? "Expired" : `${stepText(1)}: read your proposal`,
      note: expired ? "This proposal ran out. Ask Brandon for a new one." : until ? `Good until ${day(until)}.` : "",
      href: expired ? "" : `/q/${q.token}`,
      go: "Open my proposal",
      at: q.sentAt || row.created_at,
    });
  }

  // Bills that came from a proposal say which step they are.
  const fromProposal = new Map(quotes.map((r) => r.utm || {}).filter((q) => q.billId).map((q) => [q.billId, q]));
  for (const a of ags) {
    const amt = a.amount_cents ? money(a.status === "paid" ? a.paid_cents || a.amount_cents : a.amount_cents) : "";
    // plan: which tier a monthly plan is for ("Tier 2 — …" in the note), so
    // the portal's Monthly plans tab can mark "Your plan".
    const tierN = a.kind === "plan" ? (String(a.note || "").match(/^Tier (\d)/) || [])[1] : null;
    // kind / amount / what: the portal's pay cards say "Pay $175" and what it
    // is for. money: bills go under "Quotes & payments", the rest under "Forms".
    const base = { id: a.id, type: "agreement", day: a.day_id || null, kind: a.kind, amount: a.status === "paid" ? "" : amt, what: billFor(a), money: a.kind === "invoice" || a.status === "signed", key: "a" + a.id, title: `${paperTitle(a)}${a.period ? ` · ${a.period}` : ""}`, at: a.signed_at || a.created_at, href: `/sign/${a.token}`, invoice: a.kind === "invoice" ? `/sign/${a.token}/pdf` : "", plan: tierN ? `t${tierN}` : null };
    if (a.status === "paid") {
      out.push({ ...base, state: "done", status: isUpkeepPlan(a) ? "On" : a.sign_required && a.signed_at ? "Signed and paid" : "Paid", detail: [isUpkeepPlan(a) ? `${amt} a month` : amt, a.signed_at ? `signed ${day(a.signed_at)}` : ""].filter(Boolean).join(" · "), note: "", go: "Open it" });
    } else if (a.status === "signed" && signOnly(a.kind)) {
      out.push({ ...base, money: false, state: "done", status: "Signed", detail: a.signed_at ? `signed ${day(a.signed_at)}` : "", note: "", go: "Open it" });
    } else if (a.status === "signed") {
      out.push({ ...base, state: "todo", status: "Signed. Payment still to do", detail: [amt, a.signed_at ? `signed ${day(a.signed_at)}` : ""].filter(Boolean).join(" · "), note: "", go: "Open and pay" });
    } else if (fromProposal.has(a.id)) {
      const check = fromProposal.get(a.id).payBy === "check";
      // No amount with a check: the button would read "Pay $450" when it is already in the mail.
      out.push({ ...base, amount: check ? "" : amt, state: "todo", status: `${stepText(3)}: ${check ? "waiting on your check" : "pay your bill"}`, detail: [amt, "you signed"].join(" · "), note: "", go: check ? "Check details" : "Open and pay" });
    } else if (offerExpired(a)) {
      out.push({ ...base, state: "expired", status: "Expired", detail: [amt, `sent ${day(a.created_at)}`].filter(Boolean).join(" · "), note: "This one ran out. Ask Brandon for a new one.", href: "", go: "" });
    } else {
      const until = offerExpiry(a);
      const needsSign = a.kind !== "invoice" && a.sign_required;
      out.push({ ...base, state: "todo", status: needsSign ? "Needs your signature" : "Needs payment", detail: [amt, `sent ${day(a.created_at)}`].filter(Boolean).join(" · "), note: until ? `Good until ${day(until)}.` : "", go: needsSign ? "Read and sign" : "Open and pay" });
    }
  }

  // Things waiting on the client first, then newest first.
  const rank = { todo: 0, expired: 1, done: 2 };
  return out.sort((x, y) => rank[x.state] - rank[y.state] || new Date(y.at) - new Date(x.at));
}
