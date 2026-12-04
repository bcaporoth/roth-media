"use client";

// Studio → Money → Quotes (2026-11-15). Build up to three options for one
// client from building blocks; the price is time × your hourly rate plus
// flat extras. Make the link, then send it yourself (Text / Email open your
// own Messages or Gmail — nothing sends on its own). Blocks & rate live in
// the panel at the bottom. Math in lib/quotes.js; saved via /api/admin/quotes.

import { useEffect, useMemo, useState } from "react";
import { aboutTime, groupBlocks, lineInfo, money, optionTotals, quoteTotals, quoteExpired, quoteExpiry, QUOTE_DAYS } from "../lib/quotes";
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
  business: prefill.business || "", when: prefill.when || "", note: "", recommended: 0,
  options: LABELS.map((label) => ({ label, lines: [] })),
  from: prefill.from || "",
  credit: null,
});
// "Set your price" is his own reminder on a price with no number yet, never the client's.
const lineFrom = (b) => ({ block: b.id, name: b.name, unit: b.unit, qty: 1, shoot: b.shoot, edit: b.edit, flat: b.flat, note: /set your price/i.test(b.note || "") ? "" : b.note || "" });
const day = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const enc = encodeURIComponent;
// The date picker's "2026-12-06" → "Saturday, December 6", the words the client reads.
const dayWords = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : "");

function statusOf(q) {
  if (q.status === "paid") return { key: "paid", label: `Paid ${money(q.paid || 0)}` };
  if (q.status === "signed") return { key: "signed", label: "Signed, not paid yet" };
  if (q.status === "void") return { key: "void", label: "Voided" };
  if (quoteExpired(q)) return { key: "expired", label: "Expired" };
  const left = Math.max(0, Math.ceil((quoteExpiry(q).getTime() - Date.now()) / 86400000));
  return { key: "sent", label: `${q.viewedAt ? "Opened" : "Sent"} · ${left} day${left === 1 ? "" : "s"} left` };
}

function Line({ l, block, rate, onChange, onRemove }) {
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
        <span>{each ? `${money(each)} each` : "No price yet: tap Change"}</span>
        <button type="button" className="qb-link" onClick={() => setOpen((v) => !v)}>{open ? "Done" : "Change"}</button>
        <button type="button" className="qb-link" onClick={onRemove}>Remove</button>
      </div>
      {open && (
        <div className="qb-line-edit">
          <label className="qb-line-whatbox"><span>What they get <small>they read this under the name</small></span><input value={l.note || ""} onChange={(e) => onChange({ ...l, note: e.target.value })} /></label>
          <label><span>Min on site</span><input type="number" min="0" value={l.shoot} onChange={num("shoot")} /></label>
          <label><span>Min editing</span><input type="number" min="0" value={l.edit} onChange={num("edit")} /></label>
          <label><span>Flat $</span><input type="number" min="0" value={l.flat} onChange={num("flat")} /></label>
          {block && (block.shoot !== l.shoot || block.edit !== l.edit || block.flat !== l.flat) && <small>Only changes this quote. Your usual: {block.shoot}/{block.edit} min{block.flat ? `, ${money(block.flat)}` : ""}.</small>}
        </div>
      )}
    </li>
  );
}

// 2026-12-04, Brandon: "Even this part's kind of complex." Prices are tap
// tiles now (tap again = one more), like Quick bill on the client page.
const shortName = (name) => String(name || "").split(":")[0].trim();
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
                <button key={b.id} type="button" className={"qbill-tap" + (n ? " is-on" : "")} onClick={() => add(b.id)} title={b.name}>
                  <span className="qbill-name">{shortName(b.name)}</span>
                  <span className="qbill-price">{money(priceOf(b))}</span>
                  {n > 0 && <em className="qbill-n">×{n}</em>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p className="qp-title qp-cart-title">In the cart</p>
      {o.lines.length === 0 && <p className="gcard-meta">Nothing yet. Tap a price above. Tap it again for one more.</p>}
      <ul className="qb-lines">
        {o.lines.map((l, k) => (
          <Line key={`${l.block}-${k}`} l={l} block={blockOf(l.block)} rate={rate}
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

// 2026-12-04, Brandon on the old grid of boxes: "I still can't see the text
// completely in here. I also don't see any buttons in this area." Each price
// is a card now: the whole name shows, tap it to change it, Save.
function Settings({ settings, onSaved }) {
  const [openId, setOpenId] = useState(null); // the price that is open, or "rate"
  const [draft, setDraft] = useState(null); // a copy of it while he edits
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [gone, setGone] = useState([]);
  const rate = Number(settings.rate) || 0;
  const priceOf = (b, r = rate) => optionTotals({ lines: [{ ...b, qty: 1 }] }, r).total;
  const openUp = (b) => { setMsg(""); setOpenId(b.id); setDraft({ ...b, byTime: Boolean(b.shoot || b.edit) }); };
  const shut = () => { setOpenId(null); setDraft(null); };
  const setD = (k) => (e) => setDraft((d) => ({ ...d, [k]: k === "name" || k === "unit" ? e.target.value : e.target.value === "" ? "" : Math.max(0, Number(e.target.value) || 0) }));

  async function push(nextRate, blocks, removed, done) {
    setBusy(true); setMsg("");
    try {
      const j = await api({ action: "settings", rate: nextRate, blocks, removed });
      onSaved(j.settings); setGone(removed); shut(); setMsg(done);
    } catch (e) { setMsg(e.message); }
    finally { setBusy(false); }
  }
  function save() {
    if (openId === "rate") return push(draft.rate, settings.blocks, gone, "Saved ✓");
    const { byTime, isNew, ...b } = draft;
    const clean = { ...b, name: String(b.name || "").trim() || "New price", shoot: byTime ? Number(b.shoot) || 0 : 0, edit: byTime ? Number(b.edit) || 0 : 0, flat: Number(b.flat) || 0 };
    const blocks = isNew ? [...settings.blocks, clean] : settings.blocks.map((x) => (x.id === clean.id ? clean : x));
    return push(rate, blocks, gone, "Saved ✓");
  }
  function remove() {
    if (draft.isNew) return shut();
    if (!confirmTap(`Take "${shortName(draft.name)}" off your price list?`)) return;
    return push(rate, settings.blocks.filter((x) => x.id !== draft.id), [...gone, draft.id], "Removed ✓");
  }
  const addNew = () => { setMsg(""); const id = `b${Math.random().toString(16).slice(2, 8)}`; setOpenId(id); setDraft({ id, name: "", unit: "each", shoot: 0, edit: 0, flat: "", note: "", byTime: false, isNew: true }); };

  const editor = () => (
    <div className="qp-edit">
      <label className="cpn-f"><span>What it is <small>the words before a : are the button&apos;s name</small></span>
        <textarea rows={Math.max(2, Math.ceil(String(draft.name).length / 44))} value={draft.name} onChange={setD("name")} placeholder="Drone video" autoFocus={draft.isNew} />
      </label>
      <label className="cpn-f"><span>What they get <small>a few words your client reads under the name</small></span>
        <textarea rows={2} value={/set your price/i.test(draft.note || "") ? "" : draft.note || ""} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} />
      </label>
      {draft.byTime ? (
        <div className="qp-time">
          <label className="cpn-f"><span>Minutes on site</span><input type="number" min="0" inputMode="numeric" value={draft.shoot} onChange={setD("shoot")} /></label>
          <label className="cpn-f"><span>Minutes editing</span><input type="number" min="0" inputMode="numeric" value={draft.edit} onChange={setD("edit")} /></label>
          <label className="cpn-f"><span>Plus a set price</span><span className="cpn-inline">$<input className="cpn-num" type="number" min="0" inputMode="numeric" value={draft.flat} onChange={setD("flat")} /></span></label>
          <p className="gcard-meta">At {money(rate)} an hour that comes to <strong>{money(priceOf(draft))}</strong>. <button type="button" className="qb-link" onClick={() => setDraft((d) => ({ ...d, byTime: false }))}>Use one set price instead</button></p>
        </div>
      ) : (
        <label className="cpn-f qp-price"><span>Price</span>
          <span className="cpn-inline">$<input className="cpn-num" type="number" min="0" inputMode="numeric" value={draft.flat} onChange={setD("flat")} /> for one <input className="qp-unit" value={draft.unit} onChange={setD("unit")} aria-label="One what" /></span>
        </label>
      )}
      <div className="gcard-actions">
        <button type="button" className="abtn" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="achip" onClick={shut}>Cancel</button>
        {!draft.byTime && <button type="button" className="qb-link" onClick={() => setDraft((d) => ({ ...d, byTime: true }))}>Price it by time</button>}
        {!draft.isNew && <button type="button" className="qb-link qp-remove" onClick={remove} disabled={busy}>Remove</button>}
      </div>
    </div>
  );

  return (
    <div className="qb-settings">
      <p className="gcard-meta">Tap a price to change it. This is the list behind your quote buttons, Quick bill, and the price list your clients see. A quote you already sent never changes.</p>
      {msg && <p className="ix-flash" role="status">{msg}</p>}
      <div className="qp-group">
        <p className="qp-title">Your hourly rate</p>
        {openId === "rate" ? (
          <div className="qp-edit">
            <label className="cpn-f qp-price"><span>Shooting and editing</span>
              <span className="cpn-inline">$<input className="cpn-num" type="number" min="25" inputMode="numeric" value={draft.rate} onChange={(e) => setDraft({ rate: e.target.value })} /> an hour</span>
            </label>
            <div className="gcard-actions">
              <button type="button" className="abtn" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
              <button type="button" className="achip" onClick={shut}>Cancel</button>
            </div>
          </div>
        ) : (
          <button type="button" className="qp-row" onClick={() => { setMsg(""); setOpenId("rate"); setDraft({ rate: String(rate) }); }}>
            <span className="qp-name">Shooting and editing, by the hour</span>
            <span className="qp-price-tag">{money(rate)}</span>
            <span className="qp-change">Change</span>
          </button>
        )}
      </div>
      {groupBlocks(settings.blocks).map((g) => (
        <div key={g.title} className="qp-group">
          <p className="qp-title">{g.title}</p>
          {g.rows.map((b) => (openId === b.id ? <div key={b.id}>{editor()}</div> : (
            <button key={b.id} type="button" className="qp-row" onClick={() => openUp(b)}>
              <span className="qp-name">{b.name}{b.note && !/set your price/i.test(b.note) && <small className="qp-what">{b.note}</small>}</span>
              <span className={"qp-price-tag" + (priceOf(b) ? "" : " is-none")}>{priceOf(b) ? money(priceOf(b)) : "No price yet"}</span>
              <span className="qp-change">{priceOf(b) ? "Change" : "Set a price"}</span>
            </button>
          )))}
        </div>
      ))}
      {draft?.isNew ? editor() : <div><button type="button" className="achip qp-new" onClick={addNew}>+ Add a price</button></div>}
    </div>
  );
}

export default function QuoteBuilder({ initial = [], settings: initialSettings, prefill = null, asked = [] }) {
  const [list, setList] = useState(initial);
  const [settings, setSettings] = useState(initialSettings);
  const [q, setQ] = useState(() => blankQuote(prefill || {}));
  const [open, setOpen] = useState(Boolean(prefill) || initial.length === 0);
  const [shown, setShown] = useState(1); // choices on screen: one to start, up to three
  const [more, setMore] = useState(false); // phone, business
  const [dayIso, setDayIso] = useState(""); // the date picker's value; q.when holds the words
  const [showSettings, setShowSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [made, setMade] = useState(null);
  const [msg, setMsg] = useState("");
  const say = (m) => { setMsg(m); setTimeout(() => setMsg(""), 3000); };
  const set = (k) => (e) => setQ((x) => ({ ...x, [k]: e.target.value }));
  const rate = settings.rate;
  const filled = q.options.filter((o) => o.lines.length);
  const totals = useMemo(() => q.options.map((o) => quoteTotals(o, { rate, credit: q.credit })), [q.options, rate, q.credit]);

  // Gift cards and credits this person can use (walk-in gift card, a
  // friend's link, a thank-you credit). Looked up from their email.
  const [credits, setCredits] = useState([]);
  async function findCredits(email) {
    const e = String(email || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { setCredits([]); return; }
    try { const j = await api({ action: "credits", email: e }); setCredits(j.credits || []); } catch { setCredits([]); }
  }
  useEffect(() => { if (prefill?.email) findCredits(prefill.email); }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
      const opts = keep.map(({ o }) => (keep.length === 1 && LABELS.includes(o.label) ? { ...o, label: "Your quote" } : o));
      const j = await api({ action: "create", quote: { ...q, rate, options: opts, recommended: rec } });
      setList(j.quotes);
      setMade({ url: j.url, copy: j.copy, phone: q.phone, email: q.email, name: q.name });
      setQ(blankQuote());
      setShown(1); setMore(false); setDayIso("");
      setCredits([]);
    } catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  }

  async function act(action, quote) {
    if (action === "delete" && !confirmTap(`Delete the quote for ${quote.name}? This can't be undone.`)) return;
    if (action === "void" && !confirmTap(`Void the quote for ${quote.name}? The link stops working.`)) return;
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
          <p className="qb-made-title"><strong>Done. It is in {made.name}&apos;s portal now.</strong> Nothing has been sent. Want to send the link yourself too?</p>
          <p className="qb-made-link"><a href={made.url} target="_blank" rel="noopener noreferrer">{made.url}</a></p>
          <div className="gcard-actions">
            {made.phone && <a className="abtn" href={`sms:${made.phone.replace(/[^\d+]/g, "")}?&body=${enc(made.copy.sms)}`}>Text it</a>}
            {made.email && <a className={"abtn" + (made.phone ? " abtn-ghost" : "")} href={`mailto:${made.email}?subject=${enc(made.copy.subject)}&body=${enc(made.copy.body)}`}>Email it</a>}
            <button type="button" className="achip" onClick={() => copy(made.url, "Link")}>Copy link</button>
            <button type="button" className="achip" onClick={() => setMade(null)}>Close</button>
          </div>
        </div>
      )}

      {!open ? (
        <button type="button" className="abtn" onClick={() => { setOpen(true); setMade(null); }}>+ New quote</button>
      ) : (
        <form className="cprof-card qb-form" onSubmit={create}>
          <h2 className="cpn-h">New quote</h2>
          {asked.length > 0 && (
            <div className="qb-asked">
              <p className="qb-asked-title">What they asked for</p>
              <dl>{asked.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </div>
          )}
          <h3 className="qb-step">1. Who is it for?</h3>
          <div className="cpn-row">
            <label className="cpn-f"><span>Name *</span><input value={q.name} onChange={set("name")} required /></label>
            <label className="cpn-f"><span>Email * <small>the receipt goes here</small></span><input type="email" value={q.email} onChange={(e) => setQ((x) => ({ ...x, email: e.target.value, credit: null }))} onBlur={(e) => findCredits(e.target.value)} required /></label>
          </div>
          {more || q.phone || q.business ? (
            <div className="cpn-row">
              <label className="cpn-f"><span>Phone</span><input type="tel" value={q.phone} onChange={set("phone")} /></label>
              <label className="cpn-f"><span>Business</span><input value={q.business} onChange={set("business")} /></label>
            </div>
          ) : (
            <button type="button" className="qb-link qb-more" onClick={() => setMore(true)}>+ Phone and business</button>
          )}

          <h3 className="qb-step">2. The day</h3>
          <div className="cpn-row qb-day">
            <label className="cpn-f"><span>What day? <small>leave it empty if there is no day yet</small></span>
              <input type="date" value={dayIso} onChange={(e) => { setDayIso(e.target.value); setQ((x) => ({ ...x, when: dayWords(e.target.value) })); }} />
            </label>
            <label className="cpn-f"><span>They will read <small>change the words if you like</small></span>
              <input value={q.when} onChange={set("when")} placeholder="Saturday, December 6" />
            </label>
          </div>
          <label className="cpn-f"><span>About the day <small>they read this on the quote, your words</small></span><textarea rows={2} value={q.note} onChange={set("note")} /></label>

          {credits.length > 0 && (
            <p className="gcard-meta qb-credits">
              <strong>They have {credits.map((c) => `${money(c.amount)} (${c.label})`).join(" and ")} to use.</strong> You don&apos;t take it off here. They can tick it on the quote page if they want to use it, or keep it for later.
            </p>
          )}

          <h3 className="qb-step">3. Tap what they get</h3>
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

          <h3 className="qb-step">4. Send it to their cart</h3>
          {err && <p className="cform-error">{err}</p>}
          <div className="gcard-actions">
            <button type="submit" className="abtn" disabled={busy || !filled.length}>{busy ? "Making it…" : `Put it in their portal${filled.length ? ` (${filled.map((o, k) => money(totals[q.options.indexOf(o)].total)).join(" / ")})` : ""}`}</button>
            <button type="button" className="achip" onClick={() => { setOpen(false); setQ(blankQuote()); setErr(""); setShown(1); setMore(false); setDayIso(""); }}>Cancel</button>
          </div>
          <p className="gcard-meta">It shows at the top of their portal. They {shown > 1 ? "pick one, " : ""}sign and pay when they are ready. Good for {QUOTE_DAYS} days. Nothing gets emailed.</p>
        </form>
      )}

      <h2 className="cpn-h">Your quotes{list.length ? ` (${list.length})` : ""}</h2>
      {list.length === 0 ? <p className="gcard-meta">None yet.</p> : (
        <ul className="cpn-list">
          {list.map((x) => {
            const st = statusOf(x);
            const url = `${typeof window === "undefined" ? "" : window.location.origin}/q/${x.token}`;
            return (
              <li key={x.id} className={`cprof-card cpn-card qb-card is-${st.key}`}>
                <div className="cpn-top">
                  <strong>{x.business || x.name}</strong>
                  <span className={`cpn-status is-${st.key === "paid" ? "live" : st.key === "sent" || st.key === "signed" ? "soon" : "ended"}`}>{st.label}</span>
                </div>
                <p className="gcard-meta">{x.business ? `${x.name} · ` : ""}{x.email} · made {day(x.sentAt || x.createdAt)}{x.credit ? ` · they used ${money(x.credit.amount)} (${x.credit.label})` : ""}</p>
                <ul className="qb-card-opts">
                  {(x.options || []).map((o, k) => (
                    <li key={k} className={x.picked === k ? "is-picked" : ""}>
                      <span>{o.label}{x.recommended === k ? " ★" : ""}{x.picked === k ? " · picked" : ""}</span>
                      <b>{money(quoteTotals(o, x).total)}</b>
                    </li>
                  ))}
                </ul>
                <div className="gcard-actions">
                  <button type="button" className="achip" onClick={() => copy(url, "Link")}>Copy link</button>
                  <a className="achip" href={`/q/${x.token}`} target="_blank" rel="noopener noreferrer">Open</a>
                  {x.phone && <a className="achip" href={`sms:${x.phone.replace(/[^\d+]/g, "")}`}>Text</a>}
                  {st.key !== "paid" && st.key !== "void" && <button type="button" className="achip" onClick={() => act("void", x)}>Void</button>}
                  {st.key !== "paid" && <button type="button" className="achip" onClick={() => act("delete", x)}>Delete</button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="cpn-h">Your prices</h2>
      {showSettings ? (
        <Settings settings={settings} onSaved={setSettings} />
      ) : (
        <button type="button" className="achip" onClick={() => setShowSettings(true)}>Show your prices ({settings.blocks.length})</button>
      )}
    </div>
  );
}
