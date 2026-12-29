// The invoice itself, on the client's bill page, so it is right there without
// opening a file (2026-12-23, Brandon: "make sure it's easy for the client to
// see this"). Same words and look as the PDF (lib/paper-pdf.js).
import "../app/theme/invoice.css";
import { BRAND, COMPANY, billLines, money } from "../lib/agreements";
import { invoiceNumber } from "../lib/paper-pdf";
import { paidHow } from "../lib/paid-by-hand";
import { realEmail } from "../lib/no-email";
import { EMAIL } from "../lib/site";

const day = (t) => new Date(t).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });

export default function InvoiceSheet({ row }) {
  const paid = row.status === "paid";
  const { title, items, rows, included, notes, due } = billLines(row);
  const how = paid ? paidHow(row) : "";
  return (
    <section className={"inv" + (paid ? " is-paid" : "")} aria-label="Invoice">
      <header className="inv-top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark-on-light.png" alt={BRAND} width="645" height="144" />
        <p><strong>Invoice</strong><span>{invoiceNumber(row)}</span></p>
      </header>
      <div className="inv-band">
        <p className="inv-sum"><span>{paid ? "Paid in full" : "Total due"}</span><strong>{money(paid ? row.paid_cents || row.amount_cents : row.amount_cents)}</strong></p>
        <dl>
          <div><dt>Invoice date</dt><dd>{day(row.created_at)}</dd></div>
          <div><dt>{paid ? "Paid on" : "Due"}</dt><dd>{paid ? `${day(row.paid_at || row.created_at)}${how ? ` · ${how}` : ""}` : due || "On receipt"}</dd></div>
        </dl>
      </div>
      <div className="inv-who">
        <p><span>Bill to</span><strong>{row.business || row.client_name}</strong>{row.business && <em>{row.client_name}</em>}{realEmail(row.client_email) && <em>{row.client_email}</em>}</p>
        <p><span>From</span><strong>{BRAND}</strong><em>{COMPANY}</em><em>{EMAIL}</em></p>
      </div>
      <div className="inv-for">
        {(rows.length ? rows : [{ name: title, cents: row.amount_cents, details: [] }]).map((r, i) => (
          <div key={i} className="inv-item">
            <p className="inv-line"><strong>{r.name}</strong><b>{money(r.cents)}</b></p>
            {r.details.length > 0 && <ul>{r.details.map((t, k) => <li key={k}>{t}</li>)}</ul>}
          </div>
        ))}
        {items.length > 0 && <ul>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>}
        {included.length > 0 && <><p className="inv-sub">Also included</p><ul>{included.map((t, i) => <li key={i}>{t}</li>)}</ul></>}
        {rows.length > 1 && <p className="inv-line inv-total"><span>Total</span><b>{money(row.amount_cents)}</b></p>}
      </div>
      {notes.length > 0 && <div className="inv-notes"><p className="inv-sub">Good to know</p><ul>{notes.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
    </section>
  );
}
