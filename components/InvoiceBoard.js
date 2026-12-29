"use client";

// Studio → Billing → Invoices: every invoice, agreement and proposal in one list.
// Tap one and everything for it is together: send it, mark it paid, look or
// print, then what has happened to it, beside the invoice as the client sees it. "New invoice" picks
// a client and uses the same Quick bill as their page.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import CopyButton from "./CopyButton";
import EmailPaper from "./EmailPaper";
import InvoiceEdit from "./InvoiceEdit";
import PaidForm from "./PaidForm";
import QuickBill from "./QuickBill";

const usd = (cents) => "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });
const TABS = [
  ["wait", "Waiting to be paid", (x) => x.invoice && !x.paid],
  ["sign", "Waiting to be signed", (x) => !x.invoice && !x.signed && !x.expired],
  ["paid", "Paid", (x) => x.invoice && x.paid],
  ["agree", "Signed agreements", (x) => !x.invoice && x.signed],
  ["all", "All", () => true],
];

async function save(payload) {
  const res = await fetch("/api/admin/agreements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "Couldn't save that");
}

// The shoot date the client sees on their invoice. Empty = "to be scheduled".
function ShootDate({ x, onChange }) {
  const [day, setDay] = useState(x.shoot.day), [time, setTime] = useState(x.shoot.time);
  const [state, setState] = useState(""), [err, setErr] = useState("");
  const first = x.name.split(/\s+/)[0] || "They";
  const same = day === x.shoot.day && time.trim() === x.shoot.time;
  async function submit(e) {
    e.preventDefault();
    setErr(""); setState("busy");
    try { await save({ setShoot: true, id: x.id, day, time: day ? time : "" }); setState("done"); onChange(); } catch (er) { setErr(er.message); setState(""); }
  }
  return (
    <section className="ivb-group">
      <h3>Shoot date</h3>
      <form className="qbill-days ivb-shoot" onSubmit={submit}>
        <label className="cpn-f"><span>Date</span><input type="date" value={day} onChange={(e) => { setDay(e.target.value); setState(""); }} /></label>
        <label className="cpn-f"><span>Time <small>if you know it</small></span><input value={time} onChange={(e) => { setTime(e.target.value); setState(""); }} maxLength={60} placeholder="9 AM to 12 PM" disabled={!day} /></label>
        <button type="submit" className="achip" disabled={same || state === "busy"}>{state === "busy" ? "Saving…" : "Save date"}</button>
      </form>
      <p className="gcard-meta" role="status">{state === "done" ? `Saved. ${first} sees it on the invoice now.` : x.shoot.day ? `${first} sees this on the invoice.` : x.shoot.line ? "The invoice says the date is to be scheduled." : "There is no shoot date on this invoice."}</p>
      {err && <p className="cform-error" role="alert">{err}</p>}
    </section>
  );
}

function Details({ x, onChange, onPaid }) {
  const [paying, setPaying] = useState(false);
  const [sure, setSure] = useState(false);
  const [editing, setEditing] = useState(false), [changed, setChanged] = useState(false);
  const [err, setErr] = useState("");
  const url = `https://rothmediaco.com${x.href}`;
  const first = x.name.split(/\s+/)[0] || "them";
  const kind = x.invoice ? "invoice" : x.proposal ? "proposal" : "agreement";
  const sms = `Hey ${first}, it's Brandon. Here's your ${x.paid && x.invoice ? "paid " : ""}${kind}${x.invoice ? ` for ${x.what}` : ""}: ${url}`;
  async function act(payload, then = onChange) {
    setErr("");
    try { await save(payload); then(); } catch (e) { setErr(e.message); }
  }
  if (editing && x.edit) return <InvoiceEdit x={x} save={save} onDone={() => { setEditing(false); setChanged(true); onChange(); }} onCancel={() => setEditing(false)} />;
  return (
    <div className="ivb-body">
      {x.sheet}
      <div className="ivb-side">
        {!x.expired && (
          <section className="ivb-group">
            <h3>Send it</h3>
            <div className="gcard-actions ivb-send">
              {x.email && <EmailPaper {...(x.quote ? { quote: x.quote } : { id: x.id })} className="abtn" label={x.both ? "Email invoice and agreement" : `Email the ${kind}`} onSent={onChange} />}
              {x.phone && <a className="achip" href={`sms:${x.phone.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(sms)}`}>Text it</a>}
              <CopyButton className="achip" text={url} label="Copy link" />
            </div>
            {!x.email && <p className="gcard-meta">There is no email on file for {first}, so copy the link or print it.</p>}
          </section>
        )}
        {x.invoice && !x.paid && (x.edit || x.agreement) && (
          <section className="ivb-group">
            <h3>Change it</h3>
            {x.edit && <div className="gcard-actions"><button type="button" className="achip" onClick={() => { setChanged(false); setEditing(true); }}>Edit invoice</button></div>}
            {!x.edit && <p className="gcard-meta">{first} signed for this price, so it stays as it is. For anything extra, make a new invoice.</p>}
            {changed && <p className="gcard-meta" role="status">Saved. {first}&apos;s link shows the new version. If you already emailed it, send it again.</p>}
          </section>
        )}
        {x.invoice && !x.paid && (
          <section className="ivb-group">
            <h3>Paid by check or cash?</h3>
            {paying
              ? <PaidForm what={x.what} amount={x.amount} onSave={(f) => act({ markPaid: true, id: x.id, method: f.method, ref: f.ref, date: f.date }, onPaid)} onCancel={() => setPaying(false)} />
              : <div className="gcard-actions"><button type="button" className="achip" onClick={() => setPaying(true)}>Mark paid</button></div>}
          </section>
        )}
        {x.shoot && <ShootDate x={x} onChange={onChange} />}
        <section className="ivb-group">
          <h3>Look or print</h3>
          <div className="gcard-actions">
            <a className="achip" href={x.href} target="_blank" rel="noreferrer">See what {first} sees</a>
            {x.token && !x.expired && <a className="achip" href={`/sign/${x.token}/pdf`} target="_blank" rel="noreferrer">Print</a>}
            {x.token && !x.expired && <a className="achip" href={`/sign/${x.token}/pdf?download=1`}>Download</a>}
            {x.agreement && <a className="achip" href={`/sign/${x.agreement}`} target="_blank" rel="noreferrer">Signed agreement</a>}
            {x.clientId && <a className="achip" href={`/portal/admin/clients/${x.clientId}#money`}>{first}&apos;s page</a>}
          </div>
        </section>
        {x.steps}
        {x.invoice && !x.paid && !x.agreement && (
          <div className="gcard-actions">
            {sure
              ? <><button type="button" className="achip achip-danger" onClick={() => act({ void: true, id: x.id })}>Yes, take it back</button><button type="button" className="achip" onClick={() => setSure(false)}>Keep it</button></>
              : <button type="button" className="achip achip-danger" onClick={() => setSure(true)}>Take it back</button>}
          </div>
        )}
        {sure && <p className="gcard-meta">{first}&apos;s link stops working and it leaves this list.</p>}
        {err && <p className="cform-error" role="alert">{err}</p>}
      </div>
    </div>
  );
}

function NewInvoice({ clients, startId, onMade }) {
  const [id, setId] = useState(startId);
  const c = clients.find((x) => x.id === id);
  return (
    <section className="ivb-new" aria-label="New invoice">
      <label className="cpn-f"><span>Who is it for?</span>
        <select value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Pick a client</option>
          {clients.map((x) => <option key={x.id} value={x.id}>{x.name || x.email}{x.business ? ` (${x.business})` : ""}</option>)}
        </select>
      </label>
      {c ? <QuickBill key={c.id} client={c} business={c.business} noEmail={c.noEmail} onMade={onMade} /> : <p className="gcard-meta">Not on the list? <a href="/portal/admin/clients">Add them under Clients</a> first. Need a signature too? <a href="/portal/admin/quotes">Make a proposal</a>, and the invoice makes itself when they sign.</p>}
    </section>
  );
}

export default function InvoiceBoard({ items, clients, openId = "", clientId = "" }) {
  const router = useRouter();
  const start = items.find((x) => x.id === openId);
  const [tab, setTab] = useState(start ? TABS.find(([, , f]) => f(start))[0] : "wait");
  const [open, setOpen] = useState(start ? start.id : "");
  const [find, setFind] = useState("");
  const [adding, setAdding] = useState(clients.some((c) => c.id === clientId));
  const openRow = useRef(null);
  useEffect(() => { if (start) openRow.current?.scrollIntoView({ block: "start" }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = () => router.refresh();

  const waiting = items.filter((x) => x.invoice && !x.paid), paid = items.filter((x) => x.invoice && x.paid);
  const sum = (list) => usd(list.reduce((a, x) => a + x.cents, 0));
  const words = find.trim().toLowerCase();
  const list = items.filter((x) => (words ? [x.who, x.name, x.email, x.what, x.number, x.amount].join(" ").toLowerCase().includes(words) : TABS.find(([k]) => k === tab)[2](x)));

  return (
    <div className="ivs ivb">
      <div className="ivb-top">
        <p className="ivb-sum"><strong>{sum(waiting)}</strong> waiting on {waiting.length} invoice{waiting.length === 1 ? "" : "s"}<span>{sum(paid)} paid on {paid.length}</span></p>
        <div className="gcard-actions">
          <button type="button" className="abtn" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? "Close" : "+ New invoice"}</button>
          <a className="achip" href="/portal/admin/quotes">+ New proposal</a>
        </div>
      </div>
      {adding && <NewInvoice clients={clients} startId={clients.some((c) => c.id === clientId) ? clientId : ""} onMade={refresh} />}
      <div className="ivb-filter">
        <div className="gcard-actions" role="group" aria-label="Show">
          {TABS.map(([k, label, f]) => <button key={k} type="button" className={"achip" + (!words && tab === k ? " achip-primary" : "")} aria-pressed={!words && tab === k} onClick={() => { setTab(k); setFind(""); }}>{label} {items.filter(f).length}</button>)}
        </div>
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a name, number or amount" aria-label="Find an invoice" />
      </div>
      {list.length === 0 && <p className="inbox-hint">{words ? "Nothing matches that." : tab === "wait" ? "Nobody owes you on an invoice right now." : tab === "sign" ? "Nothing is waiting on a signature." : "Nothing here yet."}</p>}
      <ul className="ivb-list">
        {list.map((x) => (
          <li key={x.id} className={open === x.id ? "is-open" : ""} ref={start?.id === x.id ? openRow : null}>
            <button type="button" className="ivb-row" aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? "" : x.id)}>
              <span className="ivb-who"><strong>{x.who}</strong><em>{x.what}</em><small>{[x.number, x.paid && x.paidLine ? x.paidLine : `Made ${x.made}`].filter(Boolean).join(" · ")}</small></span>
              <span className="ivb-end"><b>{x.amount}</b><i className={"ivb-state is-" + (x.state.tone || "new")}>{x.state.label}</i></span>
            </button>
            {open === x.id && <Details x={x} onChange={refresh} onPaid={() => { if (tab === "wait") setTab("paid"); refresh(); }} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
