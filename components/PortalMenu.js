"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

// The Services & prices tab, made tappable (2026-11-30, Brandon: "make this
// something very interactable. Make it very known that these are obviously
// buttons that they can click on, and then they can see their shopping list
// increase down below"). Every line is a button with "+ Add" on it. What the
// client picks lands in "Your list" under the menu, with a running total.
// A small bar rides the bottom of the screen while the list is out of view,
// so the total is always in sight.
//
// The list is only an estimate for the client: nothing is ordered or charged
// here. "Get a quote for this list" opens their chat with the list already
// typed in, and they press send. The list is kept in this browser only
// (localStorage), so it is still there when they come back.
const KEY = "rm_menu_list_v1";
// "Show me" buttons (2026-11-30, Brandon: "a couple of buttons or a dropdown,
// and they can change what they end up seeing"). Each section has a group;
// the buttons pick which group shows. The list underneath keeps everything
// they picked, whatever is showing. Their choice is remembered in this browser.
const SHOW_KEY = "rm_menu_show_v1";
const SHOWS = [["business", "Business"], ["wedding", "Weddings"], ["family", "Portraits"], ["all", "Everything"]];
const MAX = 99;
const money = (n) => "$" + (Number.isInteger(n) ? n.toLocaleString("en-US") : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export default function PortalMenu({ sections, notes, lead = "business", switcher = false }) {
  const rows = useMemo(() => sections.flatMap((s) => s.rows), [sections]);
  const byKey = useMemo(() => Object.fromEntries(rows.map((r) => [r.key, r])), [rows]);
  const [list, setList] = useState({});
  // No buttons (every client): the whole of their own list shows.
  const [show, setShow] = useState(switcher ? lead : "all");
  const shows = SHOWS.filter(([k]) => k === "all" || sections.some((s) => s.group === k));
  const shown = show === "all" ? sections : sections.filter((s) => s.group === show);
  // The reel and ads notes only matter when business lines are on screen.
  const shownNotes = shown.some((sec) => sec.group === "business") ? notes : notes.slice(0, 1);
  const pickShow = (k) => {
    setShow(k);
    try {
      window.localStorage.setItem(SHOW_KEY, k);
    } catch {}
  };
  const [ready, setReady] = useState(false);
  const [listSeen, setListSeen] = useState(false);
  const listRef = useRef(null);

  // Bring back the list they started last time.
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(KEY) || "{}");
      const clean = {};
      for (const [k, v] of Object.entries(saved || {})) {
        const q = Math.round(Number(v));
        if (byKey[k] && q > 0) clean[k] = Math.min(byKey[k].single ? 1 : MAX, q);
      }
      setList(clean);
      const savedShow = window.localStorage.getItem(SHOW_KEY);
      if (switcher && savedShow && SHOWS.some(([k]) => k === savedShow)) setShow(savedShow);
    } catch {}
    setReady(true);
  }, [byKey, switcher]);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(list));
    } catch {}
  }, [list, ready]);

  // The bottom bar hides once "Your list" itself is on screen.
  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setListSeen(e.isIntersecting), { rootMargin: "0px 0px -120px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Always worked out from the newest list, so two fast taps count as two.
  const change = (key, fn) =>
    setList((cur) => {
      const q = fn(cur[key] || 0);
      const next = { ...cur };
      if (q > 0) next[key] = Math.min(MAX, q);
      else delete next[key];
      return next;
    });
  const set = (key, q) => change(key, () => q);
  const step = (key, by) => change(key, (q) => q + by);
  // A choose-one row (a session): picking one takes the others off.
  const choose = (r) =>
    setList((cur) => {
      const next = { ...cur };
      const on = Boolean(cur[r.key]);
      for (const o of rows) if (o.pick === r.pick) delete next[o.key];
      if (!on) next[r.key] = 1;
      return next;
    });
  const tap = (r) => (r.pick ? choose(r) : change(r.key, (q) => (r.single ? (q ? 0 : 1) : q + 1)));

  const picked = rows.filter((r) => list[r.key] > 0).map((r) => ({ ...r, qty: list[r.key] }));
  const count = picked.reduce((n, r) => n + r.qty, 0);
  const once = picked.reduce((n, r) => n + (r.monthly ? 0 : r.price * r.qty), 0);
  const monthly = picked.reduce((n, r) => n + (r.monthly ? r.price * r.qty : 0) + (r.monthlyAdd || 0) * r.qty, 0);
  const unpriced = picked.filter((r) => !(r.price > 0) && !r.free).length;
  const say = "I'd like a quote for: " + picked.map((r) => (r.single ? r.name : `${r.qty} × ${r.name}`)).join(", ");
  const toList = () => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <>
      <div className="pt-menu-head">
        <h2 id="pt-menu-h" className="cx-kick">Services &amp; prices</h2>
        <p className="pt-menu-lede"><strong>{shown.some((sec) => sec.pick) ? "Pick a project, then tap any add-ons." : "Tap anything to add it to your list."}</strong> Your list and the total add up below.</p>
      </div>

      {switcher && shows.length > 2 && (
        <div className="pt-show" role="group" aria-label="Choose what the list shows">
          <span className="pt-show-label">Show me</span>
          {shows.map(([k, label]) => (
            <button key={k} type="button" className={`pt-show-btn${show === k ? " is-on" : ""}`} aria-pressed={show === k} onClick={() => pickShow(k)}>{label}</button>
          ))}
        </div>
      )}

      {shown.filter((sec) => sec.pick).map((sec) => (
        <div key={sec.title} className="pt-sessions-wrap">
          <h3 className="pt-menu-title">{sec.title}</h3>
          <ul className="pt-sessions">
            {sec.rows.map((r) => {
              const on = Boolean(list[r.key]);
              return (
                <li key={r.key} className={`pt-session${on ? " is-on" : ""}`}>
                  <button type="button" className="pt-session-main" onClick={() => tap(r)} aria-pressed={on} aria-label={on ? `Take the ${r.name} session off your list` : `Choose the ${r.name} session`}>
                    <span className="pt-session-name">{r.name}</span>
                    <span className="pt-session-price">{money(r.price)}</span>
                    <span className="pt-session-gets">
                      {r.note.split(" · ").filter(Boolean).map((g) => <span key={g}>{g}</span>)}
                    </span>
                    <span className="pt-pick-add" aria-hidden="true">{on ? "✓ Chosen" : "Choose"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {sec.foot && <p className="pt-menu-foot">{sec.foot}</p>}
        </div>
      ))}

      <div className="pt-menu-grid">
        {shown.filter((sec) => !sec.pick).map((sec) => (
          <article key={sec.title} className="pt-menu-sec">
            <h3 className="pt-menu-title">{sec.title}</h3>
            <ul className="pt-picks">
              {sec.rows.map((r) => {
                const q = list[r.key] || 0;
                const stepper = q > 0 && !r.single;
                return (
                  <li key={r.key} className={`pt-pick${q ? " is-on" : ""}${stepper ? " has-qty" : ""}`}>
                    <button
                      type="button"
                      className="pt-pick-main"
                      onClick={() => tap(r)}
                      aria-pressed={r.single ? q > 0 : undefined}
                      aria-label={r.single ? (q ? `Take ${r.name} off your list` : `Add ${r.name} to your list`) : `Add one ${r.name} to your list`}
                    >
                      <span className="pt-menu-name">{r.name}</span>
                      <span className="pt-menu-price">{r.price > 0 ? <><strong>{money(r.price)}</strong> <small>{r.unit}</small></> : <small>{r.free || "Priced in your quote"}</small>}</span>
                      {r.note && <span className="pt-menu-note">{r.note}</span>}
                      {!stepper && <span className="pt-pick-add" aria-hidden="true">{q ? "✓ Added" : "+ Add"}</span>}
                    </button>
                    {stepper && (
                      <span className="pt-qty" role="group" aria-label={`How many: ${r.name}`}>
                        <button type="button" onClick={() => step(r.key, -1)} aria-label={`One less ${r.name}`}>−</button>
                        <b aria-live="polite">{q}</b>
                        <button type="button" onClick={() => step(r.key, 1)} aria-label={`One more ${r.name}`}>+</button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {sec.foot && <p className="pt-menu-foot">{sec.foot}</p>}
          </article>
        ))}
      </div>

      <div id="my-list" ref={listRef} className={`pt-list${count ? " has-items" : ""}`} aria-labelledby="pt-list-h">
        <div className="pt-list-head">
          <h3 id="pt-list-h" className="pt-list-title">Your list {count > 0 && <span key={count} className="pt-list-count">{count}</span>}</h3>
          {count > 0 && <button type="button" className="pt-list-clear" onClick={() => setList({})}>Clear list</button>}
        </div>

        {count === 0 ? (
          <p className="pt-list-empty">Nothing on your list yet. Tap anything above and it shows up here.</p>
        ) : (
          <>
            <ul className="pt-list-rows">
              {picked.map((r) => (
                <li key={r.key}>
                  <span className="pt-list-name">{r.name}{r.note && r.monthlyAdd ? <small>{r.note}</small> : null}</span>
                  {r.single ? (
                    <span className="pt-list-one" />
                  ) : (
                    <span className="pt-qty pt-qty--sm" role="group" aria-label={`How many: ${r.name}`}>
                      <button type="button" onClick={() => step(r.key, -1)} aria-label={`One less ${r.name}`}>−</button>
                      <b>{r.qty}</b>
                      <button type="button" onClick={() => step(r.key, 1)} aria-label={`One more ${r.name}`}>+</button>
                    </span>
                  )}
                  <span className="pt-list-amt">{r.price > 0 ? <>{money(r.price * r.qty)}{r.monthly && <small> a month</small>}</> : <small>{r.free ? "Free" : "Priced in your quote"}</small>}</span>
                  <button type="button" className="pt-list-x" onClick={() => set(r.key, 0)} aria-label={`Take ${r.name} off your list`}>×</button>
                </li>
              ))}
            </ul>

            <dl className="pt-list-totals">
              <div className="pt-list-total">
                <dt>Estimate</dt>
                <dd key={once}>{money(once)}</dd>
              </div>
              {monthly > 0 && (
                <div>
                  <dt>Each month</dt>
                  <dd key={monthly}>{money(monthly)}</dd>
                </div>
              )}
              {unpriced > 0 && (
                <div>
                  <dt>Still to price</dt>
                  <dd>{unpriced} {unpriced === 1 ? "thing" : "things"}</dd>
                </div>
              )}
            </dl>
            <p className="pt-list-fine">This is an estimate, not a bill. Nothing is ordered or charged here. The price in your written quote is the real one.</p>
          </>
        )}

        <div className="pt-menu-act">
          {count > 0 ? (
            <Link className="cx-btn cx-btn--light cx-btn--sm" href={`/portal/chat?say=${encodeURIComponent(say)}`}>Get a quote for this list</Link>
          ) : (
            <Link className="cx-btn cx-btn--light cx-btn--sm" href={`/portal/chat?say=${encodeURIComponent("I'd like a quote for: ")}`}>Ask for a quote</Link>
          )}
          <Link className="cx-btn cx-btn--ghost cx-btn--sm" href="/portal/call">Book a call</Link>
        </div>
        {count > 0 && <p className="pt-list-fine">The button opens your chat with this list already typed in. Press send and it goes to Brandon.</p>}
      </div>

      <div className="pt-plans-more pt-plans-more--one">
        <div>
          <h3 className="pt-plans-h3">Good to know</h3>
          <ul className="pt-plans-rules">{shownNotes.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      </div>

      {count > 0 && !listSeen && (
        <button type="button" className="pt-listbar" onClick={toList}>
          <span key={count} className="pt-list-count">{count}</span>
          <span className="pt-listbar-what">On your list</span>
          <span className="pt-listbar-amt">{money(once)}{monthly > 0 && <small> + {money(monthly)} a month</small>}</span>
          <span className="pt-listbar-go">See my list ↓</span>
        </button>
      )}
    </>
  );
}
