"use client";

// Studio → Today → Leads (2026-12-16). The old Inbox tab is gone; this block
// is where website leads live now. Tap a lead to open its buttons:
//   Text / Call / Email — open your own Messages, Phone or Mail with the
//     first-reply words ready to edit (nothing sends by itself). Tapping one
//     marks a New lead Contacted.
//   Book it — makes the client, a calendar shoot (and a shoot day for
//     business), and marks them Booked. Same as the old Inbox button.
//   Not a fit — archives the lead. It stays on their client page and in the
//     database; it just stops showing here.
// Every past form, handled or not, is still on that person's client page.

import { useState } from "react";
import Link from "next/link";

const SHOWN = 6;

async function patch(body) {
  const res = await fetch("/api/admin/inbox", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true, // Text/Call/Email leave the page — let the save finish
  });
  if (!res.ok) throw new Error("save failed");
  return res.json();
}

export default function TodayLeads({ rows: initial }) {
  const [rows, setRows] = useState(initial);
  const [openId, setOpenId] = useState(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState({});

  const say = (id, text) => setMsg((m) => ({ ...m, [id]: text }));
  const update = (id, fn) => setRows((list) => list.map((r) => (r.id === id ? fn(r) : r)));

  function touched(r) {
    if (r.flag !== "New") return;
    update(r.id, (x) => ({ ...x, flag: "Contacted", waiting: false, late: false }));
    patch({ id: r.id, touch: true }).catch(() => say(r.id, "Couldn't mark them Contacted — try again"));
  }

  async function bookIt(r) {
    if (busy) return;
    setBusy(r.id);
    try {
      const res = await fetch("/api/admin/book", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't book it");
      update(r.id, (x) => ({ ...x, booked: j }));
    } catch (e) {
      say(r.id, e.message || "Couldn't book it");
    } finally {
      setBusy("");
    }
  }

  async function notAFit(r) {
    if (busy) return;
    setBusy(r.id);
    try {
      await patch({ id: r.id, status: "archived" });
      setRows((list) => list.filter((x) => x.id !== r.id));
      setOpenId(null);
    } catch {
      say(r.id, "Couldn't save — try again");
    } finally {
      setBusy("");
    }
  }

  if (!rows.length) return <p className="today-empty">You&apos;re caught up. No open leads.</p>;
  const shown = all ? rows : rows.slice(0, SHOWN);

  return (
    <>
      <ul className="tlist">
        {shown.map((r) => {
          const open = r.id === openId;
          return (
            <li key={r.id}>
              <button type="button" className="trow tlead" aria-expanded={open} onClick={() => setOpenId(open ? null : r.id)}>
                <span className="trow-top">
                  <strong>{r.name}</strong>
                  <span className={"dchip" + (r.late ? " is-over" : "")}>{r.flag}</span>
                </span>
                <span className="trow-sub">{[r.kind, r.summary].filter(Boolean).join(" · ")}</span>
                {r.next && !r.booked && <span className={`trow-next ix-tone-${r.tone}`}>{r.next}</span>}
              </button>
              {open && (
                <div className="tlead-open">
                  {(r.phone || r.email) && (
                    <p className="trow-sub">{[r.phone, r.email].filter(Boolean).join(" · ")}</p>
                  )}
                  {r.booked ? (
                    <p className="trow-sub">
                      <strong>Booked.</strong>{" "}
                      {r.booked.clientId && <Link href={`/portal/admin/clients/${r.booked.clientId}`}>Open their client page →</Link>}
                    </p>
                  ) : (
                    <div className="tcard-actions">
                      {r.sms && <a className="abtn" href={r.sms} onClick={() => touched(r)}>Text</a>}
                      {r.tel && <a className="abtn abtn-ghost" href={r.tel} onClick={() => touched(r)}>Call</a>}
                      {r.mail && <a className={"abtn" + (r.sms ? " abtn-ghost" : "")} href={r.mail} onClick={() => touched(r)}>Email</a>}
                      <button type="button" className="abtn ix-book" onClick={() => bookIt(r)} disabled={!!busy}>
                        {busy === r.id ? "Booking…" : "✓ Book it"}
                      </button>
                      <button type="button" className="achip" onClick={() => notAFit(r)} disabled={!!busy}>Not a fit</button>
                    </div>
                  )}
                  {!r.booked && r.flag === "New" && (
                    <p className="today-note">Text, Call or Email opens a first reply for you to edit, and marks them Contacted.</p>
                  )}
                  {msg[r.id] && <p className="today-hint" role="status">{msg[r.id]}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length > SHOWN && (
        <p className="today-note">
          <button type="button" className="achip" onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `Show all ${rows.length}`}
          </button>
        </p>
      )}
    </>
  );
}
