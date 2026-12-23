"use client";
// "In this project" on a project page (2026-12-17, Brandon: "everything I do
// is a project"). Brandon (Studio): show it to the client or not, and file
// any of their galleries, quotes, bills and forms under it with one tap.
// The client (portal): what is in it, each with its button.
// Data: lib/project-items-server.js projectThings.
import { useState } from "react";

async function api(body) {
  const res = await fetch("/api/days", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "Couldn't save that");
  return j;
}

export default function ProjectThings({ dayId, role = "brandon", ready = true, items: start = [], show: showStart = true, clientFirst = "They" }) {
  const [items, setItems] = useState(start);
  const [show, setShow] = useState(showStart);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const here = items.filter((x) => x.day === dayId);
  const rest = items.filter((x) => x.day !== dayId);

  async function file(x, on) {
    setBusy(x.key); setError("");
    try { await api({ action: "day-file", dayId, type: x.type, id: x.id, on }); setItems((all) => all.map((y) => (y.key === x.key ? { ...y, day: on ? dayId : null, dayTitle: "" } : y))); }
    catch (e) { setError(e.message); } finally { setBusy(""); }
  }
  async function toggleShow() {
    setBusy("show"); setError("");
    try { const r = await api({ action: "day-show", dayId, show: !show }); setShow(r.show); }
    catch (e) { setError(e.message); } finally { setBusy(""); }
  }

  if (role !== "brandon") {
    if (!here.length) return null;
    return (
      <section className="pthings is-client" aria-label="In this project">
        <p className="kick-sm">In this project</p>
        <ul className="pthings-list">
          {here.map((x) => (
            <li key={x.key} className="pthings-row">
              <span className="pthings-main"><strong>{x.title}</strong><em>{x.detail}</em></span>
              {x.invoice && <a className="pt-see" href={x.invoice} target="_blank" rel="noopener">See invoice</a>}
              {x.href && !(x.invoice && x.state === "done") && <a className={x.state === "todo" ? "pt-pay-go" : "pthings-go"} href={x.href}>{x.type === "gallery" ? "Open" : x.state === "todo" && x.amount && (x.kind === "invoice" || /^Signed/.test(x.status || "")) ? `Pay ${x.amount}` : x.go || "Open"}</a>}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section className="pthings" aria-label="In this project">
      <div className="pthings-top">
        <p className="kick-sm">In this project</p>
        <button type="button" className={"achip pthings-show" + (show ? " is-on" : "")} aria-pressed={show} onClick={toggleShow} disabled={busy === "show" || !ready}>
          {show ? `✓ ${clientFirst} can see it` : `Hidden from ${clientFirst}`}
        </button>
      </div>
      {!ready && <p className="sm-sqlhint">Run <code>supabase/projects-everywhere.sql</code> once in the Supabase SQL editor to file galleries, quotes and bills under projects.</p>}
      {error && <p className="cform-error" role="alert">{error}</p>}
      {ready && (
        <>
          {here.length ? (
            <ul className="pthings-list">
              {here.map((x) => (
                <li key={x.key} className="pthings-row">
                  <span className="pthings-main"><strong>{x.title}</strong><em>{x.detail}</em></span>
                  <button type="button" className="achip" onClick={() => file(x, false)} disabled={busy === x.key}>Take out</button>
                </li>
              ))}
            </ul>
          ) : <p className="gcard-meta is-wrap">Nothing filed here yet. Add their gallery, quote, bills or forms below and {clientFirst} sees them on this project.</p>}
          {rest.length > 0 && (
            <>
              <button type="button" className="achip" aria-expanded={more} onClick={() => setMore((v) => !v)}>{more ? "Close" : `+ Add from their things (${rest.length})`}</button>
              {more && (
                <ul className="pthings-list">
                  {rest.map((x) => (
                    <li key={x.key} className="pthings-row">
                      <span className="pthings-main"><strong>{x.title}</strong><em>{x.detail}{x.dayTitle ? ` · in ${x.dayTitle}` : ""}</em></span>
                      <button type="button" className="abtn" onClick={() => file(x, true)} disabled={busy === x.key}>{x.dayTitle ? "Move here" : "Add"}</button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
