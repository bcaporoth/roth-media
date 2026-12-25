"use client";

// Command Center → "Book a meeting" (2026-11-24, Brandon: "takes me to
// Calendly, allows me to put the client in so they can meet with me on a
// certain day and at a certain time, and populates into both our calendars").
// Calendly opens right here with the client's name and email filled in;
// Brandon picks the time and books. Calendly puts it on his calendar, emails
// the client the invite (theirs), and the profile shows "Call booked"
// (api/call-booked, `sid` = the client's intake or inquiry row).

import { useEffect, useState } from "react";
import { CALENDLY } from "../lib/site";

// One kind since 2026-12-22: the 30-minute phone call. Calendly's free plan
// keeps one event live, and Brandon chose the call over the in-person meeting.

export default function CalendlyBook({ name = "", email = "", phone = "", sid = "", label = "Book a call", className = "achip achip-primary", onBooked, inline = false }) {
  // inline: no button, Calendly is simply there (the Meeting tab on a client's page).
  const [open, setOpen] = useState(inline);
  const [booked, setBooked] = useState(false);
  const [host, setHost] = useState("");
  useEffect(() => { setHost(window.location.hostname); }, []);
  useEffect(() => {
    if (!open) return;
    function onMessage(e) {
      if (e.origin !== "https://calendly.com" || e.data?.event !== "calendly.event_scheduled") return;
      setBooked(true);
      const p = e.data.payload || {};
      if (sid) fetch("/api/call-booked", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ i: sid, event: p.event?.uri || "", invitee: p.invitee?.uri || "" }) }).catch(() => {});
      onBooked?.();
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [open, sid, onBooked]);

  const first = (name || "").split(" ")[0] || "them";
  const q = new URLSearchParams({ embed_type: "Inline", hide_gdpr_banner: "1" });
  if (host) q.set("embed_domain", host);
  if (name) q.set("name", name);
  if (email) q.set("email", email);
  if (phone) q.set("a1", `Phone: ${phone}`);

  return (
    <>
      {!inline && <button type="button" className={className} onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Close Calendly" : label}</button>}
      {open && (
        <div className="cbook" role="region" aria-label={`Book a call with ${first}`}>
          <p className="cbook-head">{booked
            ? <><strong>Booked.</strong> It&apos;s on your calendar, and Calendly emailed {first} the invite for theirs.</>
            : <>Pick the day and time with {first}. Their name and email are already in.{phone ? <> Calendly asks for the number you&apos;ll call: <strong>{phone}</strong>.</> : null} When you book, it goes on <strong>both calendars</strong>.</>}</p>
          {host && <iframe className="bookcall-frame cbook-frame" src={`${CALENDLY}?${q.toString()}`} title={`Book a call with ${first}`} loading="lazy" />}
        </div>
      )}
    </>
  );
}
