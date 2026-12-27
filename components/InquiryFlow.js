"use client";

// The inquiry form (2026-11-28, Brandon): no packages and no prices on the
// site. Two screens: what it's for, then a short form. It lands in the Studio
// Inbox like every other lead and Brandon follows up with the quote.
// Businesses still go to their own form (components/BusinessAsk.js).
// To bring the priced quote builder back, flip SHOW_PRICES in lib/packages.js.

import FocusHere from "./FocusHere";
import { useEffect, useRef, useState } from "react";
import { track } from "../lib/track";
import { submitLead } from "../lib/submit-lead";
import BookCall from "./BookCall";

export const INQUIRY = {
  realestate: {
    title: "Real estate",
    desc: "Listing photos and video, plus content for you as the agent.",
    photo: { src: "/photos/45-real-estate-land-from-above.jpg", pos: "42% 62%" }, // Brandon's drone photo of a listing (2026-11-30)
    ask: "What do you need?",
    many: true,
    needs: ["Listing photos", "Listing video or walkthrough", "Reels for social", "Agent headshots & branding", "Something else"],
    date: "When do you need it?",
    datePh: "This week · the listing goes live on the 12th",
    where: "Property address or town",
    extra: { id: "brokerage", label: "Brokerage or team", ph: "Your name on the sign" },
    notesPh: "Square footage, how many listings a month, anything special about the property",
  },
  wedding: {
    title: "A wedding",
    desc: "Your day, told the way it felt. Photography, a film, or both.",
    photo: { src: "/photos/40-wedding-just-married-mid-laugh.jpg", pos: "50% 28%" },
    ask: "What are you looking for?",
    needs: ["Photography", "A wedding film", "Both", "Not sure yet"],
    date: "Your date",
    datePh: "June 14, 2027, or a month if you're still deciding",
    where: "Venue (or town if you're still deciding)",
    notesPh: "Ceremony and reception times, must-have moments, anything on your mind",
  },
  family: {
    title: "Portraits",
    desc: "Engagements, seniors, families. An hour with your people.",
    photo: { src: "/photos/07-senior-portrait-last-light.jpg", pos: "50% 22%" },
    ask: "What kind of session?",
    needs: ["Engagement", "Senior photos", "Family", "Couple", "Something else"],
    date: "When would you like to shoot?",
    datePh: "A weekend in October, golden hour if we can",
    where: "Your town",
    notesPh: "Who's in the photos, location ideas, must-have shots",
  },
};
const ORDER = ["realestate", "wedding", "family"];
const BIZ_PHOTO = { src: "/photos/43-gym-between-the-reps.jpg", pos: "62% 35%" };

function Arrow({ back = false }) {
  return (
    <svg className={back ? "qt-arrow-back" : "cx-arrow"} viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d={back ? "M20 12H5M11 6l-6 6 6 6" : "M4 12h15M13 6l6 6-6 6"} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function InquiryFlow({ initialCategory = "", initialDate = "" }) {
  const topRef = useRef(null);
  const [category, setCategory] = useState(INQUIRY[initialCategory] ? initialCategory : "");
  const [needs, setNeeds] = useState([]);
  const [reach, setReach] = useState("Text me");
  const [status, setStatus] = useState("idle");
  const [who, setWho] = useState({ name: "", first: "", email: "", sid: "" });
  const k = INQUIRY[category] || null;
  useEffect(() => { if (status === "sent") topRef.current?.scrollIntoView({ block: "start" }); }, [status]);

  const started = useRef(false);
  const touch = (id) => { if (!started.current) { started.current = true; track("quote_started", { category: id }); } };
  const moved = useRef(false); // picked here, not arrived by link: the next step takes focus
  function pick(id) { touch(id); moved.current = true; setCategory(id); setNeeds([]); topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }
  const tap = (o) => setNeeds((cur) => (k.many ? (cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o]) : [o]));

  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    if (data._honey) return;
    setStatus("sending");
    const name = `${data.firstName || ""} ${data.lastName || ""}`.trim();
    const fields = [
      ["what it's for", k.title],
      [k.ask.replace(/\?$/, "").toLowerCase(), needs.join(", ")],
      [k.date.replace(/\?$/, "").toLowerCase(), data.date],
      [k.where.toLowerCase(), data.where],
      k.extra ? [k.extra.label.toLowerCase(), data[k.extra.id]] : ["", ""],
      ["anything else", data.notes],
      ["best way to reach", reach],
      ["name", name], ["email", data.email], ["phone", data.phone],
    ].filter(([, v]) => String(v || "").trim());
    try {
      const res = await submitLead({
        kind: "quote",
        category,
        name,
        email: data.email,
        phone: data.phone,
        subject: `${k.title === "A wedding" ? "Wedding" : k.title} inquiry — ${name}${data.where ? ` · ${String(data.where).trim()}` : ""}`,
        summary: `${k.title} inquiry${needs.length ? ` · ${needs.join(", ")}` : ""}${data.date ? ` · ${String(data.date).trim()}` : ""}`,
        fields,
      });
      track("quote_sent", { category });
      setWho({ name, first: String(data.firstName || "").trim(), email: String(data.email || ""), sid: res.id });
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div className="qt-sent" role="status" ref={topRef}><FocusHere />
        <p className="cx-kick">Inquiry sent</p>
        <h2 className="cx-h2">Got it{who.first ? `, ${who.first}` : ""}.</h2>
        <p className="cx-lede">I have your details and I&apos;ll be in touch soon. Want to talk it through sooner? Pick a time for a quick call.</p>
        <BookCall name={who.name} email={who.email} from="inquiry" sid={who.sid} />
      </div>
    );
  }

  if (!k) {
    return (
      <div className="qt-flow" ref={topRef} data-step={0}>
        <div className="qt-pane">
          <h2 className="cx-h2 qt-q">What can I help with?</h2>
          <div className="qt-doors qt-doors--biz">
            <button type="button" className="qt-door qt-door--lead" onClick={() => { window.location.href = "/quote?for=business"; }}>
              <span className="qt-door-media"><img src={BIZ_PHOTO.src} alt="" style={{ objectPosition: BIZ_PHOTO.pos }} /></span>
              <span className="qt-door-body">
                <span className="qt-door-kick">Local businesses start here</span>
                <span className="qt-door-title">My business or an event</span>
                <span className="qt-door-desc">Videos, reels and photos shot at your place, built around what you&apos;re promoting. Three quick questions and I&apos;ll be in touch.</span>
                <span className="qt-door-go">Start my inquiry <Arrow /></span>
              </span>
            </button>
            <button type="button" className="qt-door qt-door--flash" onClick={() => { window.location.href = "/quote?for=business&promo=flash"; }}>
              <span className="qt-door-body">
                <span className="qt-door-kick">Flash Film</span>
                <span className="qt-door-title">Free promo day</span>
                <span className="qt-door-desc">Saw the post? I come to your business and shoot a promo day with you. Free.</span>
                <span className="qt-door-go">Claim my free promo day <Arrow /></span>
              </span>
            </button>
          </div>
          <p className="cx-kick qt-doors-else">Something else?</p>
          <div className="qt-doors qt-doors--rest qt-doors--rest3">
            {ORDER.map((id) => (
              <button type="button" key={id} className="qt-door" onClick={() => pick(id)}>
                <span className="qt-door-media"><img src={INQUIRY[id].photo.src} alt="" loading="lazy" style={{ objectPosition: INQUIRY[id].photo.pos }} /></span>
                <span className="qt-door-body">
                  <span className="qt-door-title">{INQUIRY[id].title}</span>
                  <span className="qt-door-desc">{INQUIRY[id].desc}</span>
                  <span className="qt-door-go">Start <Arrow /></span>
                </span>
              </button>
            ))}
          </div>
          <p className="cx-fine qt-foot">Not on the list? Pick the closest one and tell me in the notes.</p>
        </div>
      </div>
    );
  }

  return (
    <form className="qt-form ba-form" onSubmit={submit} onInput={() => touch(category)} ref={topRef}>
      <input type="text" name="_honey" className="cform-honey qt-honey" tabIndex={-1} autoComplete="off" aria-hidden="true" />

      <section className="ba-step">
        <p className="ba-num">{k.title}</p>
        <h2 className="cx-h2 qt-q">{k.ask}{moved.current && <FocusHere />}</h2>
        {k.many && <p className="cx-fine ba-hint">Pick as many as fit.</p>}
        <div className="ba-q" role="group" aria-label={k.ask}>
          <div className="cx-pills ba-pills">
            {k.needs.map((o) => (
              <button type="button" key={o} className={`cx-pill${needs.includes(o) ? " is-on" : ""}`} aria-pressed={needs.includes(o)} onClick={() => { touch(category); tap(o); }}>{o}</button>
            ))}
          </div>
        </div>
      </section>

      <section className="ba-step">
        <h2 className="cx-h2 qt-q">Where should I reach you?</h2>
        <div className="qt-grid">
          <div className="cx-field"><label className="cx-label" htmlFor="iq-first">First name *</label><input className="cx-input" id="iq-first" name="firstName" required autoComplete="given-name" /></div>
          <div className="cx-field"><label className="cx-label" htmlFor="iq-last">Last name *</label><input className="cx-input" id="iq-last" name="lastName" required autoComplete="family-name" /></div>
          <div className="cx-field"><label className="cx-label" htmlFor="iq-email">Email *</label><input className="cx-input" id="iq-email" name="email" type="email" required autoComplete="email" /></div>
          <div className="cx-field"><label className="cx-label" htmlFor="iq-phone">Phone *</label><input className="cx-input" id="iq-phone" name="phone" type="tel" required autoComplete="tel" /></div>
          <div className="cx-field"><label className="cx-label" htmlFor="iq-date">{k.date}</label><input className="cx-input" id="iq-date" name="date" defaultValue={initialDate} placeholder={k.datePh} /></div>
          <div className="cx-field"><label className="cx-label" htmlFor="iq-where">{k.where}</label><input className="cx-input" id="iq-where" name="where" /></div>
          {k.extra && <div className="cx-field qt-wide"><label className="cx-label" htmlFor="iq-extra">{k.extra.label}</label><input className="cx-input" id="iq-extra" name={k.extra.id} placeholder={k.extra.ph} autoComplete="organization" /></div>}
          <div className="cx-field qt-wide"><label className="cx-label" htmlFor="iq-notes">Anything I should know?</label><textarea className="cx-textarea" id="iq-notes" name="notes" rows={3} placeholder={k.notesPh} /></div>
        </div>
        <div className="qt-reach">
          <span className="cx-label">Best way to reach you</span>
          <div className="cx-pills" role="group" aria-label="Best way to reach you">
            {["Text me", "Call me", "Email me"].map((o) => (
              <button type="button" key={o} className={`cx-pill${reach === o ? " is-on" : ""}`} aria-pressed={reach === o} onClick={() => setReach(o)}>{o}</button>
            ))}
          </div>
        </div>
      </section>

      {status === "error" && <p className="cx-error" role="alert">That didn&apos;t send. Try again, or text me at 845-549-4425.</p>}
      <div className="qt-actions ba-actions">
        <button type="submit" className="cx-btn cx-btn--light cx-btn--xl cx-btn--block" disabled={status === "sending"}>{status === "sending" ? "Sending…" : "Send my inquiry"}</button>
        <p className="qt-consent">
          By sending this you&apos;re okay with Roth Media texting or emailing you about your inquiry. No spam, no list. <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy</a>
        </p>
        {!INQUIRY[initialCategory] && <button type="button" className="cx-btn cx-btn--ghost cx-btn--sm qt-back" onClick={() => setCategory("")}><Arrow back /><span>Back</span></button>}
      </div>
    </form>
  );
}
