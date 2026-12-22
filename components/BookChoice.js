"use client";

// One booking page, two choices (2026-12-22, Brandon: "make sure people can
// book either their projects or event or the 30 minute call with me from
// Calendly"). /book on the site and /portal/call for clients both use it.
//   1. A project or event: what it is and the day they want. Nothing is
//      locked until Brandon says yes, so it never double-books a shoot day.
//   2. A 30-minute call: they pick the time themselves on Calendly.

import { useEffect, useRef, useState } from "react";
import BookCall from "./BookCall";
import { submitLead } from "../lib/submit-lead";
import { track } from "../lib/track";

const KINDS = ["Content for my business", "An event", "Real estate", "A wedding", "Portraits", "Something else"];
// What the inquiry is saved as, so the client gets the right questions later (lib/intake.js TYPES).
const CATEGORY = { "Content for my business": "business", "An event": "business", "Real estate": "realestate", "A wedding": "wedding", Portraits: "family" };

const longDay = (s) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : "");
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// portal: signed in, so we already know who they are and only ask about the job.
export default function BookChoice({ start = "", name = "", email = "", phone = "", portal = false }) {
  const [pick, setPick] = useState(["project", "call"].includes(start) ? start : "");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("idle");
  const [missing, setMissing] = useState("");
  const [sent, setSent] = useState(null);
  const [min, setMin] = useState(""); // set in the browser, so the server's date never shows
  const topRef = useRef(null);
  useEffect(() => { setMin(todayStr()); }, []);
  useEffect(() => { if (sent) topRef.current?.scrollIntoView({ block: "center" }); }, [sent]);
  const from = portal ? "portal" : "book";

  function choose(p) { setPick(p); track("book_choice", { pick: p, from }); }

  async function submit(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget).entries());
    if (d._honey) return;
    if (!kind) { setMissing("Pick what it's for first."); return; }
    setMissing(""); setStatus("sending");
    const who = { name: portal ? name : String(d.name || "").trim(), email: portal ? email : String(d.email || "").trim(), phone: portal ? phone : String(d.phone || "").trim() };
    const day = longDay(d.date);
    try {
      const res = await submitLead({
        // A client already knows Brandon: "contact" skips the new-lead thank-you email.
        kind: portal ? "contact" : "quote",
        category: CATEGORY[kind] || "",
        ...who,
        subject: `Booking request: ${kind} — ${who.name || who.email}${day ? ` · ${day}` : ""}`,
        summary: `Wants to book: ${kind}${day ? ` · ${day}` : " · no day yet"}`,
        fields: [
          ["what it's for", kind], ["day they want", day || "Not sure yet"], ["where", d.where], ["about it", d.notes],
          ["name", who.name], ["email", who.email], ["phone", who.phone],
        ].filter(([, v]) => String(v || "").trim()),
      });
      track("book_project_sent", { from });
      setSent({ ...who, day, sid: res.id });
    } catch { setStatus("error"); }
  }

  return (
    <div className="bk" ref={topRef}>
      <div className="bk-doors" role="group" aria-label="What would you like to book?">
        <button type="button" className={"bk-door" + (pick === "project" ? " is-on" : "")} aria-pressed={pick === "project"} onClick={() => choose("project")}>
          <strong>Book a project or event</strong>
          <span>Tell me what it is and the day you want.</span>
        </button>
        <button type="button" className={"bk-door" + (pick === "call" ? " is-on" : "")} aria-pressed={pick === "call"} onClick={() => choose("call")}>
          <strong>Book a 30-minute call</strong>
          <span>Pick a time and we talk it through.</span>
        </button>
      </div>

      {pick === "call" && <BookCall name={sent?.name || name} email={sent?.email || email} sid={sent?.sid || ""} from={from} dark plain />}

      {pick === "project" && sent && (
        <div className="mx-done bk-done" role="status">
          <p className="mx-done-title">Got it. I have your request.</p>
          <p>{sent.day ? `You asked for ${sent.day}. It isn't locked in yet: I'll check the day and get back to you.` : "I'll get back to you to pick a day."}</p>
          <p>Want to talk it through first? <button type="button" className="cx-link-btn" onClick={() => choose("call")}>Book a 30-minute call</button></p>
        </div>
      )}

      {pick === "project" && !sent && (
        <form className="mx-form bk-form" onSubmit={submit}>
          <input type="text" name="_honey" className="cform-honey" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <div className="mx-field" role="group" aria-label="What is it for?">
            <span className="cx-label">What is it for?</span>
            <div className="cx-pills">
              {KINDS.map((k) => <button type="button" key={k} className={"cx-pill" + (kind === k ? " is-on" : "")} aria-pressed={kind === k} onClick={() => { setKind(k); setMissing(""); }}>{k}</button>)}
            </div>
          </div>
          <div className="bk-two">
            <div className="mx-field"><label className="cx-label" htmlFor="bk-date">What day? <small>optional</small></label><input className="cx-input" id="bk-date" name="date" type="date" min={min || undefined} /></div>
            <div className="mx-field"><label className="cx-label" htmlFor="bk-where">Where? <small>optional</small></label><input className="cx-input" id="bk-where" name="where" maxLength={200} placeholder="Business, venue or town" /></div>
          </div>
          <div className="mx-field"><label className="cx-label" htmlFor="bk-notes">Tell me about it <small>optional</small></label><textarea className="cx-textarea" id="bk-notes" name="notes" rows={3} maxLength={3000} placeholder="What's happening, what time, what you want filmed" /></div>
          {!portal && (<>
            <div className="mx-field"><label className="cx-label" htmlFor="bk-name">Your name</label><input className="cx-input" id="bk-name" name="name" required autoComplete="name" defaultValue={name} /></div>
            <div className="bk-two">
              <div className="mx-field"><label className="cx-label" htmlFor="bk-email">Email</label><input className="cx-input" id="bk-email" name="email" type="email" required autoComplete="email" defaultValue={email} /></div>
              <div className="mx-field"><label className="cx-label" htmlFor="bk-phone">Phone</label><input className="cx-input" id="bk-phone" name="phone" type="tel" required autoComplete="tel" defaultValue={phone} /></div>
            </div>
          </>)}
          {missing && <p className="cx-error" role="alert">{missing}</p>}
          {status === "error" && <p className="cx-error" role="alert">That didn&apos;t send. Try again, or text me at 845-549-4425.</p>}
          <button type="submit" className="cx-btn cx-btn--light cx-btn--lg" disabled={status === "sending"}>{status === "sending" ? "Sending…" : "Ask for this booking"}</button>
          <p className="cx-fine">Your day is locked once I say yes. {!portal && <>By sending this you&apos;re okay with me texting or emailing you about it. <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy</a></>}</p>
        </form>
      )}
    </div>
  );
}
