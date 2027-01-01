// Splitting one unpaid invoice into two, so a client can pay for one thing now
// and the rest later (2027-01-01, Brandon: "allow the invoices to separate as
// well so they can pay for just the content days alone"). The items he ticks
// move to a new invoice with its own Pay button; the rest stay on the same link.
// The two always add up to what the one was. Words only, no database in here.

import { billLines, billNote, upkeepNote } from "./agreements";

const SITE = /^(?!website upkeep).*\bwebsite\b/i;
const SHOOT = /content day|event|project|drone|house|property|headshot|time on site|hours? of|film|photo|shoot/i;

// The items that can be split, or [] when there is only one or the prices aren't known.
export function splitItems(row) {
  if (row?.kind !== "invoice" || !["sent", "signed"].includes(row.status)) return [];
  const { rows } = billLines(row);
  return rows.length > 1 ? rows.map((r) => ({ name: r.name, cents: r.cents })) : [];
}

// move: positions of the items that go on the new invoice.
// → { keep, moved }, each { amount_cents, period, note }, or { error }
export function splitBill(row, move) {
  const L = billLines(row);
  if (L.rows.length < 2) return { error: "There is only one thing on this invoice, so there is nothing to split" };
  const picks = new Set(Array.isArray(move) ? move : []);
  if (![...picks].every((i) => Number.isInteger(i) && i >= 0 && i < L.rows.length)) return { error: "This invoice changed since you opened it. Reload the page and try again." };
  if (!picks.size) return { error: "Tick what goes on its own invoice" };
  if (picks.size === L.rows.length) return { error: "Leave at least one thing on this invoice" };
  const sides = [L.rows.filter((_, i) => !picks.has(i)), L.rows.filter((_, i) => picks.has(i))];
  if (sides.some((rows) => rows.reduce((a, r) => a + r.cents, 0) < 100)) return { error: "Each invoice has to be at least $1" };
  // A note goes with what it is about: the shoot date with the shoot, the
  // upkeep with the website. Anything else stays where it was.
  const about = (n) => (n.startsWith("Shoot date: ") ? (r) => SHOOT.test(r.name) && !SITE.test(r.name) : n === upkeepNote || n.startsWith("Website upkeep: ") ? (r) => SITE.test(r.name) : null);
  const noteOn = (n, side) => {
    const is = about(n), hits = is ? sides.map((rows) => rows.some(is)) : [false, false];
    return hits[0] || hits[1] ? hits[side] : side === 0;
  };
  const make = (rows, side) => ({
    amount_cents: rows.reduce((a, r) => a + r.cents, 0),
    period: rows.map((r) => r.name).join(", ").slice(0, 60),
    note: [
      billNote([...rows, ...(side === 0 ? L.included.map((name) => ({ name })) : [])], { notes: L.notes.filter((n) => noteOn(n, side)) }),
      ...(L.due ? [`Due ${L.due}`] : []),
    ].join(" · "),
  });
  return { keep: make(sides[0], 0), moved: make(sides[1], 1) };
}
