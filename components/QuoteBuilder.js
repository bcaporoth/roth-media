"use client";

// Studio → Billing → Proposals (2026-12-22; was Quotes, 2026-11-15). The words
// (typed, or pasted from a Google Doc) plus what it costs, in one link the
// client goes through in four steps: read, sign, pay, booked (lib/proposal.js).
// Build up to three options for one
// client from building blocks; the price is time × your hourly rate plus
// flat extras. Make the link, then send it yourself (Text / Email open your
// own Messages or Gmail — nothing sends on its own). Blocks & rate live in
// the panel at the bottom. Math in lib/quotes.js; saved via /api/admin/quotes.

import { useMemo, useState } from "react";
import PriceTile from "./PriceTile";
import EmailPaper from "./EmailPaper";
import PaidForm from "./PaidForm";
import ProposalText from "./ProposalText";
import { STEPS, htmlToProposal, liftPricing, PROPOSAL_MAX } from "../lib/proposal";
import { BUNDLE_DAYS, EXTRA_IDEAS, READY, addDays, eventProblem, todayNY } from "../lib/proposal-ready";
import { UPKEEP, UPKEEP_AFTER } from "../lib/agreements";
import { WEBSITE_EXTRA, aboutTime, groupBlocks, lineInfo, money, optionTotals, packageName, quoteTotals, quoteStage, QUOTE_DAYS } from "../lib/quotes";
import { confirmTap } from "../lib/confirm-tap";

async function api(payload) {
  const res = await fetch("/api/admin/quotes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "That didn't save");
  return j;
}

const LABELS = ["Simple", "Recommended", "Everything"];
const blankQuote = (prefill = {}) => ({
  name: prefill.name || "", email: prefill.email || "", phone: prefill.phone || "",
  business: prefill.business || "", when: prefill.when || "", note: "", proposal: "", recommended: 0,
  // Ready-made (lib/proposal-ready.js) unless he writes his own.
  ready: READY.filter((r) => !r.off).map((r) => r.id), heard: "", jobNotes: "", dayDate: "", eventDate: "", extras: [],
  options: LABELS.map((label) => ({ label, lines: [] })),
  from: prefill.from || "",
});
// "Set your price" is his own reminder on a price with no number yet, never the client's.
const lineFrom = (b) => ({ block: b.id, name: b.name, unit: b.unit, qty: 1, shoot: b.shoot, edit: b.edit, flat: b.flat, note: /set your price/i.test(b.note || "") ? "" : b.note || "" });
const day = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const enc = encodeURIComponent;
// The date picker's "2026-12-06" → "Saturday, December 6", the words the client reads.
const dayWords = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : "");

// The proposal's words: type them, or paste the whole Google Doc. Headings,
// bullets and tables carry over. The doc's own Pricing part is left out,
// because the price always comes last, from what he taps.
function WordsBox({ value, onChange }) {
  const [look, setLook] = useState(false);
  const [left, setLeft] = useState(""); // the Pricing part that was left out
  function paste(e) {
    const html = e.clipboardData.getData("text/html");
    const plain = e.clipboardData.getData("text/plain");
    const { text, pricing } = liftPricing(html ? htmlToProposal(html) : plain);
    if (!text && !pricing) return;
    e.preventDefault();
    const { selectionStart: a, selectionEnd: b } = e.currentTarget;
    onChange((value.slice(0, a) + text + value.slice(b)).slice(0, PROPOSAL_MAX));
    setLeft(pricing);
  }
  return (
    <div className="qb-words">
      <label className="cpn-f"><span>The proposal <small>paste your whole Google Doc here, or type it. Leave it empty to send only the price.</small></span>
        <textarea rows={value ? 14 : 5} value={value} maxLength={PROPOSAL_MAX} onChange={(e) => onChange(e.target.value)} onPaste={paste} />
      </label>
      {left && <p className="gcard-meta" role="status">The Pricing part of your doc was left out. The price comes from what you tap in step 4, so there is only one. <button type="button" className="qb-link" onClick={() => { onChange(`${value}\n\n${left}`); setLeft(""); }}>Put it back in</button></p>}
      {value && <button type="button" className="achip" aria-expanded={look} onClick={() => setLook((v) => !v)}>{look ? "Hide the preview" : "See how it reads"}</button>}
      {look && value && <div className="qb-look"><ProposalText text={value} /></div>}
    </div>
  );
}

// The ready-made way (2026-12-23): tap which ones they can choose from. The
// words, the prices and the agreement come along by themselves.
function ReadyBox({ q, setQ, blocks, rate }) {
  const [look, setLook] = useState("");
  const set = (k) => (e) => setQ((x) => ({ ...x, [k]: e.target.value }));
  const flip = (id) => setQ((x) => ({ ...x, ready: x.ready.includes(id) ? x.ready.filter((y) => y !== id) : [...x.ready, id] }));
  const setX = (i, patch) => setQ((x) => ({ ...x, extras: x.extras.map((y, k) => (k === i ? { ...y, ...patch } : y)) }));
  const addX = (name) => setQ((x) => ({ ...x, extras: [...x.extras, { name, price: name === WEBSITE_EXTRA ? sitePrice : "" }] }));
  const sitePrice = String(blocks.find((b) => b.id === "website")?.flat || "");
  const more = (id) => q.extras.filter((x) => id !== "website" || x.name.trim() !== WEBSITE_EXTRA).reduce((a, x) => a + (x.name.trim() ? Math.max(0, Math.round(Number(x.price) || 0)) : 0), 0);
  const on = READY.filter((r) => q.ready.includes(r.id));
  const soon = q.eventDate && q.ready.includes("day-event") ? eventProblem("day-event", q.eventDate) : "";
  return (
    <>
      <h3 className="qb-step">2. What can they choose from?</h3>
      <div className="qb-ready" role="group" aria-label="Ready-made proposals">
        {READY.map((r) => {
          const b = blocks.find((x) => x.id === r.id);
          return (
            <label key={r.id} className={q.ready.includes(r.id) ? "is-on" : ""}>
              <input type="checkbox" checked={q.ready.includes(r.id)} onChange={() => flip(r.id)} />
              <span>{r.label}</span><b>{b ? money(optionTotals({ lines: [{ ...b, qty: 1 }] }, rate).total + more(r.id)) : ""}</b>
            </label>
          );
        })}
      </div>
      <p className="gcard-meta">They tap the one they want, and the words, the price and the agreement follow. Both together only works when they pay for both up front and the event is {BUNDLE_DAYS} days out or more.</p>
      {(q.ready.includes("website") || q.extras.some((x) => x.name.trim() === WEBSITE_EXTRA)) && <p className="gcard-meta">The website comes with ${UPKEEP} a month upkeep. When they pay by card it starts by itself {UPKEEP_AFTER} days later. If they pay by check, send them the upkeep link each month.</p>}
      {on.length > 0 && (
        <div className="gcard-actions">
          {on.map((r) => <button key={r.id} type="button" className="achip" aria-expanded={look === r.id} onClick={() => setLook((v) => (v === r.id ? "" : r.id))}>{look === r.id ? "Hide" : "Read"}: {r.label}</button>)}
        </div>
      )}
      {on.some((r) => r.id === look) && <div className="qb-look"><ProposalText text={READY.find((r) => r.id === look).words} /></div>}

      <h3 className="qb-step">3. Extras <small>optional</small></h3>
      {q.extras.map((x, i) => (
        <div key={i} className="qb-extra">
          <label className="cpn-f"><span>What it is</span><input value={x.name} maxLength={120} onChange={(e) => setX(i, { name: e.target.value })} /></label>
          <label className="cpn-f"><span>Price</span><input type="number" min="0" step="1" inputMode="numeric" value={x.price} placeholder="Included" onChange={(e) => setX(i, { price: e.target.value })} /></label>
          <button type="button" className="qb-link" aria-label={`Remove ${x.name || "this extra"}`} onClick={() => setQ((y) => ({ ...y, extras: y.extras.filter((_, k) => k !== i) }))}>Remove</button>
        </div>
      ))}
      {q.extras.length < 10 && (
        <div className="gcard-actions">
          {EXTRA_IDEAS.filter((n) => !q.extras.some((x) => x.name === n)).map((n) => <button key={n} type="button" className="achip" onClick={() => addX(n)}>+ {n}</button>)}
          <button type="button" className="achip" onClick={() => addX("")}>+ Something else</button>
        </div>
      )}
      <p className="gcard-meta">Extras go on every choice above. They show in the proposal, the agreement and the bill. Leave the price empty and it says it&apos;s included.</p>

      <h3 className="qb-step">4. Just for them <small>all optional</small></h3>
      <label className="cpn-f"><span>What I heard from you <small>goes at the very top, one thing per line</small></span>
        <textarea rows={3} maxLength={1500} value={q.heard} onChange={set("heard")} placeholder={"You want people to see the faces behind the shop\nNobody has time to film"} /></label>
      <div className="cpn-row">
        <label className="cpn-f"><span>Content day <small>leave it empty and you set it together</small></span><input type="date" min={todayNY()} value={q.dayDate} onChange={set("dayDate")} /></label>
        <label className="cpn-f"><span>Event date <small>leave it empty and they fill it in</small></span><input type="date" min={todayNY()} value={q.eventDate} onChange={set("eventDate")} /></label>
      </div>
      {soon && <p className="cform-error">That event is less than {BUNDLE_DAYS} days away, so they can&apos;t pick both together. The first date that works is {addDays(todayNY(), BUNDLE_DAYS)}.</p>}
    </>
  );
}

// A line in the cart: the name, what they get, how many, Remove. No price
// boxes (2026-12-04, Brandon: "No adjusting of price at all."). He can still
// change the words they read under the name, for this quote only.
function Line({ l, rate, onChange, onRemove }) {
  const [open, setOpen] = useState(false);
  const num = (k) => (e) => onChange({ ...l, [k]: Math.max(0, Number(e.target.value) || 0) });
  const step = l.block === "coverage" || l.block === "photos" ? 0.5 : 1;
  const each = optionTotals({ lines: [{ ...l, qty: 1 }] }, rate).total;
  return (
    <li className="qb-line">
      <div className="qb-line-top">
        <span className="qb-line-name">{lineInfo(l).title}{lineInfo(l).info && <small className="qb-line-what">{lineInfo(l).info}</small>}</span>
        <span className="qb-qty">
          <button type="button" className="achip" aria-label="One less" onClick={() => onChange({ ...l, qty: Math.max(0, +(l.qty - step).toFixed(2)) })}>−</button>
          <input type="number" min="0" step={step} value={l.qty} onChange={num("qty")} aria-label={`How many: ${l.name}`} />
          <button type="button" className="achip" aria-label="One more" onClick={() => onChange({ ...l, qty: +(l.qty + step).toFixed(2) })}>+</button>
        </span>
      </div>
      <div className="qb-line-meta">
        <span>{money(each)} each</span>
        <button type="button" className="qb-link" onClick={() => setOpen((v) => !v)}>{open ? "Done" : "Change the words"}</button>
        <button type="button" className="qb-link" onClick={onRemove}>Remove</button>
      </div>
      {open && (
        <div className="qb-line-edit">
          <label className="qb-line-whatbox"><span>What they get <small>they read this under the name</small></span><input value={l.note || ""} onChange={(e) => onChange({ ...l, note: e.target.value })} /></label>
        </div>
      )}
    </li>
  );
}

// 2026-12-04, Brandon: "Even this part's kind of complex." Prices are tap
// tiles now (tap again = one more), like Quick bill on the client page.
function OptionCard({ o, i, rate, blocks, recommended, many, onChange, onRecommend, onCopyPrev }) {
  const t = optionTotals(o, rate);
  const blockOf = (id) => blocks.find((b) => b.id === id);
  const priceOf = (b) => optionTotals({ lines: [{ ...b, qty: 1 }] }, rate).total;
  function add(id) {
    const b = blockOf(id);
    if (!b) return;
    const have = o.lines.findIndex((l) => l.block === b.id);
    if (have >= 0) onChange({ ...o, lines: o.lines.map((l, k) => (k === have ? { ...l, qty: l.qty + 1 } : l)) });
    else onChange({ ...o, lines: [...o.lines, lineFrom(b)] });
  }
  return (
    <section className={`qb-opt${recommended ? " is-rec" : ""}`}>
      {many && (
        <div className="qb-opt-head">
          <input className="qb-opt-label" value={o.label} onChange={(e) => onChange({ ...o, label: e.target.value })} aria-label={`Choice ${i + 1} name`} />
          <button type="button" className={"achip" + (recommended ? " is-on" : "")} aria-pressed={recommended} onClick={onRecommend}>{recommended ? "★ Recommended" : "Make recommended"}</button>
        </div>
      )}
      {groupBlocks(blocks.filter((b) => priceOf(b) > 0)).map((g) => (
        <div key={g.title} className="qp-group">
          <p className="qp-title">{g.title}</p>
          <div className="qbill-taps" role="group" aria-label={g.title}>
            {g.rows.map((b) => {
              const n = o.lines.filter((l) => l.block === b.id).reduce((a, l) => a + l.qty, 0);
              return (
                <PriceTile key={b.id} b={b} price={money(priceOf(b))} n={n} onAdd={() => add(b.id)} />
              );
            })}
          </div>
        </div>
      ))}
      <p className="qp-title qp-cart-title">In the cart</p>
      {o.lines.length === 0 && <p className="gcard-meta">Nothing yet. Tap a price above. Tap it again for one more.</p>}
      <ul className="qb-lines">
        {o.lines.map((l, k) => (
          <Line key={`${l.block}-${k}`} l={l} rate={rate}
            onChange={(nl) => onChange({ ...o, lines: o.lines.map((x, j) => (j === k ? nl : x)) })}
            onRemove={() => onChange({ ...o, lines: o.lines.filter((_, j) => j !== k) })} />
        ))}
      </ul>
      {i > 0 && <div className="qb-add"><button type="button" className="achip" onClick={onCopyPrev}>Copy the choice before</button></div>}
      <div className="qb-opt-foot">
        <span>{t.shootMin ? `On site ${aboutTime(t.shootMin)}` : ""}</span>
        <strong>{money(t.total)}</strong>
      </div>
    </section>
  );
}

// "Your prices" (the list where each price could be changed) is off this page
// since 2026-12-04. Brandon: "seems like it has two of the same things here…
// I didn't necessarily want an entire section… No adjusting of price at all."
// The prices live in lib/quotes.js DEFAULT_BLOCKS (and the saved settings row).
export default function QuoteBuilder({ initial = [], settings: initialSettings, prefill = null, asked = [], clients = [] }) {
  const [list, setList] = useState(initial);
  const [settings] = useState(initialSettings);
  const [q, setQ] = useState(() => blankQuote(prefill || {}));
  const [open, setOpen] = useState(Boolean(prefill) || initial.length === 0);
  const [own, setOwn] = useState(false); // false = ready-made, true = he writes his own
  const [shown, setShown] = useState(1); // choices on screen: one to start, up to three
  const [more, setMore] = useState(false); // phone, business
  const [dayIso, setDayIso] = useState(""); // the date picker's value; q.when holds the words
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [made, setMade] = useState(null);
  const [editing, setEditing] = useState(null); // the id of the one being changed
  const [paying, setPaying] = useState(null); // the one whose Mark paid form is open
  const [msg, setMsg] = useState("");
  const say = (m) => { setMsg(m); setTimeout(() => setMsg(""), 3000); };
  const set = (k) => (e) => setQ((x) => ({ ...x, [k]: e.target.value }));
  const rate = settings.rate;
  const filled = q.options.filter((o) => o.lines.length);
  const totals = useMemo(() => q.options.map((o) => quoteTotals(o, { rate })), [q.options, rate]);

  function setOption(i, o) { setQ((x) => ({ ...x, options: x.options.map((y, j) => (j === i ? o : y)) })); }

  async function create(e) {
    e.preventDefault();
    setErr("");
    // Empty options are dropped; the recommended one follows its option.
    const keep = q.options.map((o, i) => ({ o, i })).filter(({ o }) => o.lines.length);
    const rec = Math.max(0, keep.findIndex(({ i }) => i === q.recommended));
    setBusy(true);
    try {
      // One choice only: the client should not read "Simple" above it.
      const opts = keep.map(({ o }) => (keep.length === 1 && LABELS.includes(o.label) ? { ...o, label: "Your package" } : o));
      const j = await api({ action: "create", id: editing || undefined, quote: own ? { ...q, ready: [], rate, options: opts, recommended: rec } : { ...q, rate, options: [] } });
      setList(j.quotes);
      setMade({ id: j.quote.id, url: j.url, copy: j.copy, phone: q.phone, email: q.email, name: q.name, edited: Boolean(editing) });
      reset();
      setOpen(false);
      window.scrollTo({ top: 0 });
    } catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  }

  function reset() { setQ(blankQuote()); setErr(""); setShown(1); setMore(false); setDayIso(""); setEditing(null); setOwn(false); }

  // Fill the form from one he already made. "edit" changes that one (same
  // link); "copy" starts a new one for someone else with the same words.
  function loadInto(x, mode) {
    const options = LABELS.map((label, i) => x.options?.[i] || { label, lines: [] });
    const isReady = Boolean(x.ready);
    setOwn(!isReady);
    const base = { ...blankQuote(), ...(isReady ? { ready: x.options.map((o) => o.ready) } : {}), note: x.note || "", proposal: x.proposal || "", recommended: x.recommended || 0, options: isReady ? blankQuote().options : options };
    setQ(mode === "edit" ? { ...base, name: x.name || "", email: x.email || "", phone: x.phone || "", business: x.business || "", when: x.when || "", from: x.from || "", heard: x.heard || "", jobNotes: x.jobNotes || "", dayDate: x.dayDate || "", eventDate: x.eventDate || "", extras: x.extras || [] } : base);
    setShown(isReady ? 1 : Math.max(1, (x.options || []).length));
    setEditing(mode === "edit" ? x.id : null);
    setDayIso(""); setErr(""); setMade(null); setOpen(true);
    window.scrollTo({ top: 0 });
  }

  async function markPaid(x, f) {
    try {
      const res = await fetch("/api/admin/agreements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ markPaid: true, id: x.billId, ...f }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "That didn't save");
      setPaying(null);
      setList((await api({ action: "list" })).quotes);
      say("Marked paid");
    } catch (e) { say(e.message); }
  }

  async function act(action, quote) {
    if (action === "delete" && !confirmTap(`Delete the proposal for ${quote.name}?${quote.status === "signed" ? " Its unpaid bill goes too." : ""} This can't be undone.`)) return;
    if (action === "void" && !confirmTap(`Void the proposal for ${quote.name}? The link stops working.${quote.status === "signed" ? " Its unpaid bill goes too." : ""}`)) return;
    try { const j = await api({ action, id: quote.id }); setList(j.quotes); say(action === "void" ? "Voided" : "Deleted"); }
    catch (e) { say(e.message); }
  }
  async function copy(text, what) {
    try { await navigator.clipboard.writeText(text); say(`${what} copied ✓`); } catch { window.prompt(`Copy the ${what.toLowerCase()}:`, text); }
  }

  return (
    <div className="qb">
      {msg && <p className="ix-flash qb-flash" role="status">{msg}</p>}

      {made && (
        <div className="cprof-card qb-made" role="status">
          <p className="qb-made-title"><strong>{made.edited ? `Changed. ${made.name} has the same link.` : `Done. It is in ${made.name}'s portal now.`}</strong> Nothing has been sent. Look it over, then email it from here or send the link yourself.</p>
          <p className="qb-made-link"><a href={made.url} target="_blank" rel="noopener noreferrer">{made.url}</a></p>
          <div className="gcard-actions">
            <a className="achip" href={made.url} target="_blank" rel="noopener noreferrer">See what they see</a>
            {made.phone && <a className="abtn" href={`sms:${made.phone.replace(/[^\d+]/g, "")}?&body=${enc(made.copy.sms)}`}>Text it</a>}
            <EmailPaper key={made.id} quote={made.id} className={"abtn" + (made.phone ? " abtn-ghost" : "")} />
            <button type="button" className="achip" onClick={() => copy(made.url, "Link")}>Copy link</button>
            <button type="button" className="achip" onClick={() => setMade(null)}>Close</button>
          </div>
        </div>
      )}

      {!open ? (
        <button type="button" className="abtn" onClick={() => { setOpen(true); setMade(null); }}>+ New proposal</button>
      ) : (
        <form className="cprof-card qb-form" onSubmit={create}>
          <h2 className="cpn-h">{editing ? "Change this proposal" : "New proposal"}</h2>
          <p className="gcard-meta">Your client gets one link with {STEPS.length} steps: {STEPS.map((s, i) => `${i + 1}. ${s}`).join(" · ")}.</p>
          {asked.length > 0 && (
            <div className="qb-asked">
              <p className="qb-asked-title">What they asked for</p>
              <dl>{asked.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </div>
          )}
          <div className="gcard-actions" role="group" aria-label="Kind of proposal">
            <button type="button" className={"achip" + (own ? "" : " is-on")} aria-pressed={!own} onClick={() => setOwn(false)}>Ready-made</button>
            <button type="button" className={"achip" + (own ? " is-on" : "")} aria-pressed={own} onClick={() => setOwn(true)}>Write my own</button>
          </div>
          <h3 className="qb-step">1. Who is it for?</h3>
          {clients.length > 0 && (
            <label className="cpn-f"><span>Your clients <small>pick one and the rest fills in, or type someone new below</small></span>
              <select value={clients.find((c) => c.email.toLowerCase() === q.email.trim().toLowerCase())?.id || ""} onChange={(e) => {
                const c = clients.find((x) => x.id === e.target.value);
                setQ((x) => ({ ...x, from: "", name: c?.name || "", email: c?.email || "", phone: c?.phone || "", business: c?.business || "" }));
              }}>
                <option value="">Someone new</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name || c.email}{c.business && c.business !== c.name ? ` · ${c.business}` : ""}{c.name ? ` (${c.email})` : ""}</option>)}
              </select>
            </label>
          )}
          <div className="cpn-row">
            <label className="cpn-f"><span>Name *</span><input value={q.name} onChange={set("name")} required /></label>
            <label className="cpn-f"><span>Email * <small>the receipt goes here</small></span><input type="email" value={q.email} onChange={(e) => setQ((x) => ({ ...x, email: e.target.value }))} required /></label>
          </div>
          {more || q.phone || q.business ? (
            <div className="cpn-row">
              <label className="cpn-f"><span>Phone</span><input type="tel" value={q.phone} onChange={set("phone")} /></label>
              <label className="cpn-f"><span>Business</span><input value={q.business} onChange={set("business")} /></label>
            </div>
          ) : (
            <button type="button" className="qb-link qb-more" onClick={() => setMore(true)}>+ Phone and business</button>
          )}

          {!own ? <ReadyBox q={q} setQ={setQ} blocks={settings.blocks} rate={rate} /> : (<>
          <h3 className="qb-step">2. Your words</h3>
          <WordsBox value={q.proposal} onChange={(proposal) => setQ((x) => ({ ...x, proposal }))} />

          <h3 className="qb-step">3. The day</h3>
          <div className="cpn-row qb-day">
            <label className="cpn-f"><span>What day? <small>leave it empty if there is no day yet</small></span>
              <input type="date" value={dayIso} onChange={(e) => { setDayIso(e.target.value); setQ((x) => ({ ...x, when: dayWords(e.target.value) })); }} />
            </label>
            <label className="cpn-f"><span>They will read <small>change the words if you like</small></span>
              <input value={q.when} onChange={set("when")} placeholder="Saturday, December 6" />
            </label>
          </div>
          <label className="cpn-f"><span>About the day <small>a short line at the very top, if you want one</small></span><textarea rows={2} value={q.note} onChange={set("note")} /></label>

          <h3 className="qb-step">4. The price: tap what they get</h3>
          <div className={"qb-opts" + (shown > 1 ? "" : " is-one")}>
            {q.options.slice(0, shown).map((o, i) => (
              <OptionCard key={i} o={o} i={i} rate={rate} blocks={settings.blocks} recommended={q.recommended === i} many={shown > 1}
                onChange={(no) => setOption(i, no)}
                onRecommend={() => setQ((x) => ({ ...x, recommended: i }))}
                onCopyPrev={() => setOption(i, { ...o, lines: q.options[i - 1].lines.map((l) => ({ ...l })) })} />
            ))}
          </div>
          {shown < 3 && (
            <button type="button" className="achip qb-another" onClick={() => setShown((n) => n + 1)}>
              + Give them {shown === 1 ? "a second choice" : "a third choice"}
            </button>
          )}

          </>)}

          <label className="cpn-f"><span>Notes for this job <small>optional, one per line. These print in the agreement they sign; the rest of it stays the same for everyone.</small></span>
            <textarea rows={2} maxLength={1500} value={q.jobNotes} onChange={set("jobNotes")} /></label>

          <h3 className="qb-step">5. Make the link</h3>
          {err && <p className="cform-error">{err}</p>}
          <div className="gcard-actions">
            <button type="submit" className="abtn" disabled={busy || (own ? !filled.length : !q.ready.length)}>{busy ? "Making it…" : `${editing ? "Save the changes" : "Make the proposal"}${own && filled.length ? ` (${filled.map((o, k) => money(totals[q.options.indexOf(o)].total)).join(" / ")})` : ""}`}</button>
            <button type="button" className="achip" onClick={() => { setOpen(false); reset(); }}>Cancel</button>
          </div>
          <p className="gcard-meta">{editing ? `Same link as before, and the ${QUOTE_DAYS} days start again.` : `It shows at the top of their portal, and you get the link to send. Good for ${QUOTE_DAYS} days. Nothing gets emailed.`}</p>
        </form>
      )}

      <h2 className="cpn-h">Your proposals{list.length ? ` (${list.length})` : ""}</h2>
      {list.length === 0 ? <p className="gcard-meta">None yet.</p> : (
        <ul className="cpn-list">
          {list.map((x) => {
            const st = quoteStage(x);
            const url = `${typeof window === "undefined" ? "" : window.location.origin}/q/${x.token}`;
            return (
              <li key={x.id} className={`cprof-card cpn-card qb-card is-${st.key}`}>
                <div className="cpn-top">
                  <strong>{x.business || x.name}</strong>
                  <span className={`cpn-status is-${st.key === "paid" ? "live" : ["sent", "signed", "check"].includes(st.key) ? "soon" : "ended"}`}>{st.label}</span>
                </div>
                <p className="gcard-meta">{x.business ? `${x.name} · ` : ""}{x.email} · made {day(x.sentAt || x.createdAt)}{x.credit ? ` · they used ${money(x.credit.amount)} (${x.credit.label})` : ""}</p>
                <ul className="qb-card-opts">
                  {(x.options || []).map((o, k) => (
                    <li key={k} className={x.picked === k ? "is-picked" : ""}>
                      <span>{packageName(o)}{!x.ready && x.recommended === k ? " ★" : ""}{x.picked === k ? " · picked" : ""}</span>
                      <b>{money(quoteTotals(o, x).total)}</b>
                    </li>
                  ))}
                </ul>
                <div className="gcard-actions">
                  {x.status === "signed" && x.billId && <button type="button" className="abtn" onClick={() => setPaying(paying === x.id ? null : x.id)}>Mark paid</button>}
                  {["sent", "expired"].includes(st.key) && <button type="button" className="achip" onClick={() => loadInto(x, "edit")}>Edit</button>}
                  <button type="button" className="achip" onClick={() => loadInto(x, "copy")}>Use again</button>
                  <button type="button" className="achip" onClick={() => copy(url, "Link")}>Copy link</button>
                  <a className="achip" href={`/q/${x.token}`} target="_blank" rel="noopener noreferrer">Open</a>
                  {!["void", "expired"].includes(st.key) && <EmailPaper quote={x.id} />}
                  {x.phone && <a className="achip" href={`sms:${x.phone.replace(/[^\d+]/g, "")}`}>Text</a>}
                  {st.key !== "paid" && st.key !== "void" && <button type="button" className="achip" onClick={() => act("void", x)}>Void</button>}
                  {st.key !== "paid" && <button type="button" className="achip" onClick={() => act("delete", x)}>Delete</button>}
                </div>
                {paying === x.id && <PaidForm what={x.business || x.name} amount={money(x.total)} onSave={(f) => markPaid(x, f)} onCancel={() => setPaying(null)} />}
              </li>
            );
          })}
        </ul>
      )}

    </div>
  );
}
