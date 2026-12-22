"use client";

// Studio → Clients → Emails sent (2026-12-13). Every email the site sent,
// newest first, with the From address up front so Brandon can see at a glance
// that clients only ever hear from brandon@rothventures.co. Tap a row to read
// what the client got. Data: /api/admin/emails (Resend's own log).

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";

const addr = (s) => {
  const m = String(s || "").match(/<([^>]+)>/);
  return (m ? m[1] : String(s || "")).trim().toLowerCase();
};
const when = (d) =>
  d
    ? new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })
    : "";
const STATUS = {
  delivered: "Delivered", opened: "Opened", clicked: "Clicked", sent: "Sent", queued: "Queued",
  scheduled: "Scheduled", bounced: "Bounced", complained: "Marked spam", delivery_delayed: "Delayed",
  canceled: "Canceled", failed: "Failed",
};
const BAD = new Set(["bounced", "complained", "failed", "delivery_delayed"]);

export default function SentEmails({ initial, initialHasMore, initialNext, initialError, clients, own, clientFrom }) {
  const [emails, setEmails] = useState(initial || []);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [next, setNext] = useState(initialNext || null);
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState("clients"); // clients | mine | all
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const [bodies, setBodies] = useState({});

  const ownSet = useMemo(() => new Set(own), [own]);
  const isMine = (e) => e.to.length > 0 && e.to.every((t) => ownSet.has(addr(t)));
  const offFrom = (e) => addr(e.from) !== clientFrom;

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return emails.filter((e) => {
      if (show === "clients" && isMine(e)) return false;
      if (show === "mine" && !isMine(e)) return false;
      if (!needle) return true;
      const names = e.to.map((t) => clients[addr(t)]?.name || "").join(" ");
      return [e.subject, e.from, e.to.join(" "), names].join(" ").toLowerCase().includes(needle);
    });
  }, [emails, show, q, clients, ownSet]); // eslint-disable-line react-hooks/exhaustive-deps

  const clientCount = emails.filter((e) => !isMine(e)).length;
  const offCount = emails.filter((e) => !isMine(e) && offFrom(e)).length;

  async function more() {
    if (!next) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/emails?after=${encodeURIComponent(next)}`);
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Couldn't load more");
      setEmails((xs) => [...xs, ...j.emails]);
      setHasMore(j.hasMore);
      setNext(j.next);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function toggle(id) {
    if (open === id) return setOpen(null);
    setOpen(id);
    if (bodies[id]) return;
    setBodies((b) => ({ ...b, [id]: { loading: true } }));
    try {
      const res = await fetch(`/api/admin/emails?id=${encodeURIComponent(id)}`);
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Couldn't open that email");
      setBodies((b) => ({ ...b, [id]: j.email }));
    } catch (err) {
      setBodies((b) => ({ ...b, [id]: { error: err.message } }));
    }
  }

  return (
    <div className="semail">
      <p className="inbox-hint">
        Every email the site has sent, newest first. Clients should only ever get mail from{" "}
        <strong>{clientFrom}</strong>. Anything sent from another address is marked in orange. Tap an email to see exactly what they got.
      </p>

      {error && <p className="cform-error" role="alert">{error}</p>}

      {emails.length > 0 && (
        <p className={"semail-check" + (offCount ? " is-off" : "")} role="status">
          {offCount
            ? `${offCount} of the ${clientCount} client emails below came from an address other than ${clientFrom}.`
            : `All ${clientCount} client emails below came from ${clientFrom}.`}
        </p>
      )}

      <div className="semail-bar">
        <div className="semail-tabs" role="group" aria-label="Show">
          {[["clients", "To clients"], ["mine", "To me"], ["all", "Everything"]].map(([k, l]) => (
            <button key={k} type="button" className={"ssub" + (show === k ? " is-active" : "")} aria-pressed={show === k} onClick={() => setShow(k)}>
              {l}
            </button>
          ))}
        </div>
        <input className="semail-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or subject" aria-label="Search sent emails" />
      </div>

      {rows.length === 0 && !error && <p className="inbox-hint">{emails.length ? "Nothing matches." : "No emails sent yet."}</p>}

      <ul className="semail-list">
        {rows.map((e) => {
          const body = bodies[e.id];
          const st = e.scheduledAt && new Date(e.scheduledAt) > new Date() ? "scheduled" : e.status;
          return (
            <Fragment key={e.id}>
              <li className={"semail-row" + (open === e.id ? " is-open" : "")}>
                <button type="button" className="semail-head" aria-expanded={open === e.id} onClick={() => toggle(e.id)}>
                  <span className={"semail-from" + (offFrom(e) ? " is-off" : "")}>
                    From {addr(e.from) || "unknown"}
                    {offFrom(e) && " · not your address"}
                  </span>
                  <span className="semail-subject">{e.subject || "(no subject)"}</span>
                  <span className="semail-meta">
                    To{" "}
                    {e.to.map((t, i) => {
                      const c = clients[addr(t)];
                      return (
                        <span key={t}>
                          {i > 0 && ", "}
                          {c?.name ? `${c.name} (${addr(t)})` : addr(t)}
                        </span>
                      );
                    })}
                    {e.cc.length > 0 && ` · cc ${e.cc.map(addr).join(", ")}`}
                  </span>
                  <span className="semail-meta">
                    {when(e.scheduledAt && st === "scheduled" ? e.scheduledAt : e.createdAt)}
                    {st && <span className={"semail-status" + (BAD.has(st) ? " is-bad" : "")}>{STATUS[st] || st}</span>}
                  </span>
                </button>
                {open === e.id && (
                  <div className="semail-body">
                    {e.to.map((t) => clients[addr(t)]).filter(Boolean).map((c) => (
                      <p key={c.id} className="semail-links"><Link href={`/portal/admin/clients/${c.id}`}>Open {c.name || "client"}&rsquo;s page</Link></p>
                    ))}
                    {!body || body.loading ? (
                      <p className="inbox-hint">Opening…</p>
                    ) : body.error ? (
                      <p className="cform-error" role="alert">{body.error}</p>
                    ) : body.html ? (
                      <iframe className="semail-frame" title={`Email: ${e.subject}`} sandbox="" srcDoc={body.html} />
                    ) : (
                      <pre className="semail-text">{body.text || "(empty)"}</pre>
                    )}
                    {body?.replyTo && <p className="inbox-hint">Replies go to {[].concat(body.replyTo).join(", ")}</p>}
                  </div>
                )}
              </li>
            </Fragment>
          );
        })}
      </ul>

      {hasMore && (
        <p>
          <button type="button" className="abtn" onClick={more} disabled={loading}>
            {loading ? "Loading…" : "Load older emails"}
          </button>
        </p>
      )}
    </div>
  );
}
