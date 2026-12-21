"use client";

// Studio → Clients → one person. Intake answers, orientation-call sheets
// (autosave), shoots with their day plan (flow, shots, poses, gear), galleries, payments, messages — and the next step.

import { useEffect, useRef, useState } from "react";
import { isNoEmail } from "../lib/no-email";
import { ClientShoots } from "./ShootsBoard";
import { directionsUrl } from "../lib/client-addresses";
import BalanceList from "./BalanceList";
import NotesThread from "./NotesThread";
import ReviewButton from "./ReviewButton";
import ClientLogin from "./ClientLogin";
import SendPortal from "./SendPortal";
import { openContact } from "./ContactLinks";
import { dueFor, STEPS, rebookText } from "../lib/after-delivery";
import { referralText } from "../lib/referral-rules";
import { usd } from "../lib/money-view";
import { CALL, TYPES, TYPE_LABEL, intakeUrl, typeOf, latestBrief, INTAKE } from "../lib/intake";
import { confirmTap } from "../lib/confirm-tap";
import { callOf, callLabel, callLink } from "../lib/call";
import CopyButton from "./CopyButton";
import QuickBill from "./QuickBill";
import { PAY_METHODS } from "../lib/paid-by-hand";
import LineIcon from "./LineIcon";
import AddressInput from "./AddressInput";
import CalendlyBook from "./CalendlyBook";
import { cleanWebsiteLink, websiteLabel } from "../lib/website-link";

async function api(path, payload) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", ...(String(d).length <= 10 ? { timeZone: "UTC" } : {}) }) : "");
const money = (c) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const today = () => new Date().toISOString().slice(0, 10);
const localDay = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };

export default function ClientProfile({ initial, emailReady }) {
  const [d, setD] = useState(initial);
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");
  const [type, setType] = useState(initial.type || "wedding");
  const [openCall, setOpenCall] = useState(initial.calls[0]?.id || null);
  const [pasting, setPasting] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  async function removeClient() {
    if (!confirmTap(`Delete ${d.client.name || d.client.email}? Their profile and login are removed. This can't be undone.`)) return;
    setDeleting(true);
    try { await api("/api/admin/clients", { action: "remove", id: d.client.id }); window.location.href = "/portal/admin/clients"; } catch (err) { setDeleting(false); fail(err); }
  }
  // One drawer open at a time: Projects · Forms (the "paper" tab in code) · Notes · Galleries · Quotes & payments
  // (the "money" tab in code; renamed on screen 2026-12-01, Brandon: "I don't even know what it means").
  const [noteOpen, setNoteOpen] = useState(false); // quick info at the top: the two small edit boxes
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [projCount, setProjCount] = useState(null); // what the Projects list really holds, once it has loaded
  const [tab, setTab] = useState("shoots"); // Projects first. The Calendar tab was removed 2026-11-30 (Brandon: "Start by removing the calendar")
  useEffect(() => {
    const h = typeof window !== "undefined" ? window.location.hash.slice(1) : "";
    if (h === "notes") setTab("notes"); else if (h === "forms" || h === "agreements" || h === "paperwork") setTab("paper"); else if (h === "galleries" || h === "music") setTab("gals"); else if (h === "login" || h === "settings") { setTab("settings"); setTimeout(() => document.getElementById("settings")?.scrollIntoView(), 300); } else if (h === "money" || h === "payments") setTab("money"); else if (h === "shoots" || h === "days" || h === "calendar") setTab("shoots");
  }, []);
  const [paste, setPaste] = useState({ text: "", date: "" });
  const c = d.client;
  const brief = latestBrief(d.intakes); // one record: their latest intake. The call sheet and shoots read it.
  // 2026-12-07, Brandon: a portrait or wedding client (Liz) must not be
  // treated like a business. "Getting to know them" is the business
  // questionnaire (business name, staff, marketing), so it only shows for a
  // business client or someone whose kind is not known yet.
  const kinds = [...((d.messages.find((m) => m.kind === "welcome")?.utm?.services) || []), ...d.intakes.map((it) => typeOf(it.utm?.type)), ...(initial.type ? [initial.type] : [])];
  const personalOnly = !d.discovery && kinds.length > 0 && !kinds.includes("business");
  const bookings = d.bookings || [];
  const owedCents = bookings.reduce((n, b) => n + b.owedCents, 0);
  const say = (m) => { setFlash(m); setTimeout(() => setFlash(""), 3000); };
  const fail = (e) => { setError(e.message || String(e)); setTimeout(() => setError(""), 6000); };

  async function copy(text, label) {
    try { await navigator.clipboard.writeText(text); say(`${label} copied`); } catch { window.prompt("Copy:", text); }
  }
  async function saveClient(patch) {
    // The music link rides inside inspo (lib/music-link.js): a notes save keeps it on screen too.
    const local = patch.inspo ? { ...patch, inspo: { ...patch.inspo, ...(c.inspo?.music ? { music: c.inspo.music } : {}), ...(c.inspo?.website ? { website: c.inspo.website } : {}) } } : patch;
    try { await api("/api/admin/clients", { action: "update", id: c.id, ...patch }); setD({ ...d, client: { ...c, ...local } }); say("Saved"); } catch (err) { fail(err); }
  }
  // Their Epidemic Sound invite link → the "Clear my video" button on their portal home.
  async function saveMusic(e) {
    e.preventDefault();
    return saveMusicLink(String(new FormData(e.currentTarget).get("music") || "").trim());
  }
  // 2026-12-10, Brandon: "super easily accessible for me as well, so I can
  // take my client's link and place it in there". One tap: copy the invite
  // link in Epidemic, come here, Paste link. It reads the clipboard and saves.
  async function pasteMusic() {
    let v = "";
    try { v = String(await navigator.clipboard.readText() || "").trim(); } catch { return fail(new Error("Could not read what you copied. Paste it into the box and press Save.")); }
    if (!v) return fail(new Error("Nothing copied yet. In Epidemic Sound: Settings, Safelist, Invites, Copy link."));
    return saveMusicLink(v);
  }
  async function saveMusicLink(v) {
    try {
      await api("/api/admin/clients", { action: "update", id: c.id, music: v });
      const { music: _old, ...rest } = c.inspo && typeof c.inspo === "object" ? c.inspo : {};
      setD({ ...d, client: { ...c, inspo: v ? { ...rest, music: v } : rest } });
      setError("");
      say(v ? "Saved. The button is on their page now." : "Removed. The button is off their page.");
    } catch (err) { fail(err); }
  }
  // Their website (lib/website-link.js) → the "View your website" button on
  // their portal home. Same as the music link: paste, or type and Save.
  async function saveWebsite(e) {
    e.preventDefault();
    return saveWebsiteLink(String(new FormData(e.currentTarget).get("website") || "").trim());
  }
  async function pasteWebsite() {
    let v = "";
    try { v = String(await navigator.clipboard.readText() || "").trim(); } catch { return fail(new Error("Could not read what you copied. Paste it into the box and press Save.")); }
    if (!v) return fail(new Error("Nothing copied yet. Open their site in The Local Spot and copy the address."));
    return saveWebsiteLink(v);
  }
  async function saveWebsiteLink(v) {
    try {
      const shown = v ? cleanWebsiteLink(v) : "";
      if (v && !shown) throw new Error("That doesn't look like a website address. Copy it from the address bar of their site and paste it here.");
      await api("/api/admin/clients", { action: "update", id: c.id, website: shown });
      const { website: _old, ...rest } = c.inspo && typeof c.inspo === "object" ? c.inspo : {};
      setD({ ...d, client: { ...c, inspo: shown ? { ...rest, website: shown } : rest } });
      setError("");
      say(shown ? "Saved. The View your website button is on their page now." : "Removed. The website button is off their page.");
    } catch (err) { fail(err); }
  }
  // The Save button: everything that differs from what is on file, in one call.
  function saveForm(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget).entries());
    const patch = {};
    if (f.name !== c.name) patch.name = f.name;
    if (f.email.trim() && f.email.trim().toLowerCase() !== c.email) patch.email = f.email.trim();
    if (f.phone !== c.phone) patch.phone = f.phone;
    if (f.notes !== c.notes) patch.notes = f.notes;
    if (!Object.keys(patch).length) { say("Nothing to save"); return; }
    saveClient(patch);
  }
  const link = intakeUrl({ email: isNoEmail(c.email) ? "" : c.email, name: c.name, type });
  async function intakeSent(how) {
    try {
      const r = await api("/api/admin/clients", { action: "intake-sent", email: c.email, name: c.name, phone: c.phone, type });
      if (!d.intakeSent) setD({ ...d, intakeSent: { id: r.id, created_at: new Date().toISOString(), utm: { type } }, stage: d.stage === "new" ? "intake_sent" : d.stage });
      if (how === "copy") await copy(link, "Intake link");
      if (how === "sms") openContact(`sms:${c.phone.replace(/[^\d+]/g, "")}&body=${encodeURIComponent(`Hi ${c.name.split(" ")[0] || ""} — before our call, could you fill this in? Takes five minutes: ${link}`)}`);
      if (how === "mail") openContact(`mailto:${c.email}?subject=${encodeURIComponent("Before we talk")}&body=${encodeURIComponent(`Hi ${c.name.split(" ")[0] || ""},\n\nBefore our call, could you fill this in? It takes about five minutes and means we skip the basics:\n${link}\n\n— Brandon`)}`);
    } catch (err) { fail(err); }
  }
  async function newCall() {
    // Nothing is copied: the sheet shows their brief beside each question and stores only your notes.
    try {
      const r = await api("/api/admin/clients", { action: "call-save", email: c.email, name: c.name, phone: c.phone, type, answers: {}, checks: {}, callDate: today() });
      setD({ ...d, calls: [r.item, ...d.calls], stage: ["new", "intake_sent", "intake"].includes(d.stage) ? "call" : d.stage });
      setOpenCall(r.item.id);
    } catch (err) { fail(err); }
  }
  async function addInquiry(e) {
    e.preventDefault();
    try {
      const r = await api("/api/admin/clients", { action: "add-inquiry", email: c.email, name: c.name, phone: c.phone, text: paste.text, date: paste.date });
      setD({ ...d, messages: [r.item, ...d.messages] }); setPasting(false); setPaste({ text: "", date: "" }); say("Added");
    } catch (err) { fail(err); }
  }
  // Quick delete on an agreement or bill row (2026-12-04, Brandon: "I should
  // be able to quick delete from here"). It is voided, not erased: it leaves
  // this list and their portal, and its link stops working. Paid ones stay.
  async function deleteAgreement(a) {
    const who = String(c.name || "").trim().split(/\s+/)[0] || "their";
    if (!confirmTap(`Delete "${a.title}"? It leaves ${who === "their" ? "their" : who + "'s"} portal and the link stops working.${a.signed ? " They already signed this one." : ""}`)) return;
    try {
      await api("/api/admin/agreements", { void: true, id: a.id });
      setD((x) => ({ ...x, agreements: (x.agreements || []).filter((y) => y.id !== a.id) }));
      say("Deleted");
    } catch (err) { fail(err); }
  }
  // The one agreement every client signs once (lib/agreements.js "general"). This makes the private
  // link and shows it with Copy / Text / Email. Brandon sends it himself; nothing is sent from here.
  const [madeAg, setMadeAg] = useState(null);
  async function sendWorkingAgreement() {
    try {
      const r = await api("/api/admin/agreements", { kind: "general", name: c.name, email: c.email, phone: c.phone || "", business: c.business || "" });
      setMadeAg(r);
      setD((x) => ({ ...x, agreements: [{ id: r.id, general: true, title: "Working Agreement", status: "Waiting on their signature", tone: "", detail: "made just now", href: r.url, paid: false, signed: false, owed: 0 }, ...(x.agreements || [])] }));
      say("Link made. Send it to them.");
    } catch (err) { fail(err); }
  }
  // Stop their monthly plan at the end of the month they paid for, or undo that.
  async function planStop(a, stop) {
    const first = (c.name || "").trim().split(/\s+/)[0] || "they";
    if (!confirmTap(stop ? `Stop this plan? ${first} keeps it until the end of the month already paid for. Nothing is charged after that, and nothing is refunded.` : "Keep this plan going? It will charge again on the next date.")) return;
    try {
      const r = await api("/api/admin/agreements", { planStop: stop, id: a.id });
      setD((x) => ({ ...x, agreements: (x.agreements || []).map((y) => (y.id === a.id ? { ...y, planState: r.plan.state, planLine: r.plan.line } : y)) }));
      say(stop ? "Plan will stop at the end of the paid month" : "Plan is back on");
    } catch (err) { fail(err); }
  }
  // Paid outside Studio (a check, cash, Venmo). Mark paid opens a small form:
  // how they paid, the check number, the day it came in. It counts as money collected that day.
  const [paying, setPaying] = useState(null); // the bill whose Mark paid form is open
  async function markPaid(a, f) {
    try {
      const r = await api("/api/admin/agreements", { markPaid: true, id: a.id, method: f.method, ref: f.ref, date: f.date });
      setD((x) => ({ ...x, agreements: (x.agreements || []).map((y) => (y.id === a.id ? { ...y, paid: true, status: "Paid", tone: "done", owed: 0, detail: [y.amount, r.line].filter(Boolean).join(" · ") } : y)) }));
      setPaying(null);
      say(r.detailsSaved === false ? "Marked paid. To keep the check number too, run supabase/paid-by-hand.sql once" : "Marked paid");
    } catch (err) { fail(err); }
  }
  async function deleteCall(call) {
    if (!confirmTap("Delete this call sheet?")) return;
    try { await api("/api/admin/clients", { action: "call-delete", id: call.id }); setD({ ...d, calls: d.calls.filter((x) => x.id !== call.id) }); } catch (err) { fail(err); }
  }

  // Their newest inquiry or brief, and the call they booked from it (if any).
  const forms = [...d.messages, ...d.intakes, ...(d.discovery ? [d.discovery] : [])].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const bookedCall = forms.map(callOf).find(Boolean) || null;
  const inquiry = forms.find((s) => ["quote", "home", "card", "contact", "intake", "walkin"].includes(s.kind)) || null;
  // Quotes: build one from their inquiry (same pre-fill the Inbox uses), and
  // once one is paid with no shoot on the books, one tap plans the day.
  const quotes = d.quotes || [];
  // Step 1 (getting to know them) is the richest source once it exists.
  const quoteHref = d.discovery ? "/portal/admin/quotes?from=" + d.discovery.id : inquiry && inquiry.kind !== "walkin" ? "/portal/admin/quotes?from=" + inquiry.id : "/portal/admin/quotes?client=" + c.id;
  const paidQuote = quotes.find((q) => q.status === "paid") || null;
  const needsDay = paidQuote && !(d.shoots || []).length && !(d.days || []).length;
  const planFrom = inquiry || d.messages.find((m) => m.kind === "booking") || null;
  const quoteState = (q) => (q.status === "paid" ? "Paid $" + Number(q.paid || 0).toLocaleString("en-US") : q.status === "signed" ? "Signed, not paid yet" : q.status === "void" ? "Voided" : q.viewedAt ? "Opened" : "Sent");
  async function planDay() {
    if (!planFrom || planning) return;
    setPlanning(true);
    try {
      const r = await api("/api/admin/book", { id: planFrom.id });
      window.location.assign(r.dayId ? "/portal/admin/clients/" + r.clientId + "/days/" + r.dayId : "/portal/admin/shoots#shoot-" + r.shootId);
    } catch (err) { fail(err); setPlanning(false); }
  }

  const earlyCall = Boolean(inquiry) && ["new", "intake_sent", "intake"].includes(d.stage);
  const canBook = !isNoEmail(c.email);
  // 2026-12-04, Brandon on Quotes & payments: "I must be able to also see the
  // current quotes that she has inside of this page, not inside of the forms
  // page. The forms page is purely for agreements." A plain bill (Quick bill,
  // nothing to sign) is money, so it is listed on Quotes & payments; Forms
  // keeps only what gets signed. Both still count toward what is waiting.
  const allSent = d.agreements || [];
  const signs = allSent.filter((a) => !a.bill);
  const bills = allSent.filter((a) => a.bill);
  // The three big tiles: where each one stands, in a few words.
  // Bills and agreements not paid yet, plus what is still owed on a booking
  // paid through the site (a wedding's second half).
  const waitingCents = allSent.reduce((n, a) => n + (a.owed || 0), 0) + bookings.reduce((n, b) => n + (b.owedCents || 0), 0);
  const unsentGals = d.galleries.filter((g) => !g.shared && !g.ready_sent_at).length;
  const nDays = projCount ?? (d.days || []).length;
  const coreTabs = [
    ["shoots", "Projects", nDays ? `${nDays} so far` : "None yet", false],
    ["gals", "Galleries", !d.galleries.length ? "None yet" : unsentGals ? `${unsentGals} not sent yet` : `${d.galleries.length} sent`, unsentGals > 0],
    ["money", "Quotes & payments", waitingCents ? `$${(waitingCents / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })} waiting` : "Nothing waiting", waitingCents > 0],
  ];

  return (
    <div className="cprof">
      <div className="cprof-head cprof-head2">
        <div className="cprof-who">
          {/* Quick info on the person and their number (2026-12-04, Brandon,
              about the stage tag and "client since": "this doesn't seem as
              necessary. Maybe a quick info on the person or have their
              number"). One line about them, then how to reach them. Tap the
              number to call, the email to write. */}
          {!c.notes && !noteOpen && <p className="cprof-desc"><button type="button" className="cprof-quickedit cprof-quickedit--first" onClick={() => setNoteOpen(true)}>+ Add a quick note about {c.name.split(" ")[0] || "them"}</button></p>}
          {c.notes && !noteOpen && <p className="cprof-desc">{c.notes} <button type="button" className="cprof-quickedit" onClick={() => setNoteOpen(true)}>Edit</button></p>}
          {noteOpen && <QuickForm label={`A quick note about ${c.name.split(" ")[0] || "them"}`} placeholder="Who they are, in a few words" start={c.notes || ""} onSave={(v) => { saveClient({ notes: v }); setNoteOpen(false); }} onCancel={() => setNoteOpen(false)} />}
          {phoneOpen && <QuickForm label="Their number" placeholder="Their phone number" type="tel" start={c.phone || ""} onSave={(v) => { saveClient({ phone: v }); setPhoneOpen(false); }} onCancel={() => setPhoneOpen(false)} />}
          <p className="cprof-contactline">
            {c.phone && <><a className="cprof-phone" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>{c.phone}</a> · <a href={`sms:${c.phone.replace(/[^\d+]/g, "")}`}>Text</a> · </>}
            {!c.phone && !phoneOpen && <><button type="button" className="cprof-quickedit cprof-quickedit--first" onClick={() => setPhoneOpen(true)}>+ Add their number</button> · </>}
            {isNoEmail(c.email) ? <em>no email yet</em> : <a href={`mailto:${c.email}`}>{c.email}</a>}
          </p>
          {/* Their portal home, the way they see it. Only Brandon's own
              sign-in can open it (app/portal/page.js checks). Book a meeting
              moved down to the small row with Forms, Notes and Settings
              (2026-12-04, Brandon: "throw this into the bottom with forms and
              notes and settings"); a call that is already booked still shows here. */}
          <div className="gcard-meta cprof-call">
            <a className="achip achip-primary" href={`/portal?as=${c.id}`}>See what {c.name.split(" ")[0] || "they"} sees</a>
            <SendPortal key={c.email} client={c} />
            {bookedCall && <span><strong>{callLabel(bookedCall)}</strong></span>}
          </div>
        </div>
      </div>
      {needsDay && planFrom && (
        <p className="ix-booked cprof-paid" role="status">
          <strong>Paid.</strong> Plan their shoot day next.{" "}
          <button type="button" className="abtn" onClick={planDay} disabled={planning}>{planning ? "Making it…" : "Plan their shoot day"}</button>
        </p>
      )}
      {flash && <p className="clients-flash">{flash}</p>}
      {error && <p className="cform-error">{error}</p>}
      {/* Their website, built in The Local Spot (also in Settings). Above the
          tabs so it shows whichever tab is open (2026-12-14, Brandon couldn't
          find it in the Galleries tab). With an address here their portal
          home shows "View your website". */}
      <div className="cprof-musicq cprof-website" id="website">
        <strong>Their website <em className={"cprof-musicq-state" + (c.inspo?.website ? " is-on" : "")}>{c.inspo?.website ? "On" : "Off"}</em></strong>
        <form className="cprof-quickform" key={c.inspo?.website || "none"} onSubmit={saveWebsite}>
          <input name="website" type="text" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} defaultValue={c.inspo?.website || ""} placeholder="Paste their site's address" aria-label="Their website address" />
          <button type="button" className="abtn" onClick={pasteWebsite}>Paste link</button>
          <button type="submit" className="achip">Save</button>
        </form>
        <p className="gcard-meta" role="status">{c.inspo?.website ? <>{`${c.name.split(" ")[0] || "They"} can see the "View your website" button. `}<a className="cprof-sitelink" href={c.inspo.website} target="_blank" rel="noopener noreferrer">Open {websiteLabel(c.inspo.website)} ↗</a></> : "Copy the site's address from The Local Spot, then tap Paste link. Clear the box and Save to take it off."}</p>
      </div>

      {/* The progress bar was removed 2026-11-30 (Brandon: "this is also
          redundant and takes up space"). The stage tag by their name says it. */}



      {/* Tabs are the page's header row (2026-11-15, Brandon: "toward the top,
          like the header, instead of randomly in the mid page"). */}
      {/* Easy mode (2026-12-04, Brandon: "my most important things are the
          core things that drive the business: delivering galleries, starting
          projects, getting paid"). Those three are big tiles with one line on
          where each stands; Forms, Notes and Settings sit small underneath. */}
      <div className="cprof-core" role="tablist" aria-label="The main three">
        {coreTabs.map(([k, label, sub, hot]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={"cprof-corebtn" + (tab === k ? " is-on" : "")} onClick={() => setTab(k)}>
            <LineIcon name={TAB_ICON[k]} size={20} className="cprof-tabicon" />
            <span className="cprof-corename">{label}</span>
            <span className={"cprof-coresub" + (hot ? " is-hot" : "")}>{sub}</span>
          </button>
        ))}
      </div>
      <div className="pbook-kinds cprof-tabs cprof-tabs--more" role="tablist" aria-label="More about this client">
        {[["paper", "Forms", d.messages.length + d.intakes.length + d.calls.length + (d.discovery ? 1 : 0) + signs.length || null], ["notes", "Notes", null], ["settings", "Settings", null], ["meet", "Meeting", null]].map(([k, label, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={"ifilter" + (tab === k ? " is-on" : "")} onClick={() => setTab(k)}><LineIcon name={TAB_ICON[k]} className="cprof-tabicon" /><span className="cprof-tablabel">{label}{n ? <em className="ifilter-n">{n}</em> : null}</span></button>
        ))}
      </div>

      {/* Projects: their shoots and projects. Their addresses sit in Settings
          with their other details. The big calendar for every client is the
          Command Center's own Calendar. */}
      {tab === "shoots" && (
        <div className="cprof-tabbody">
          <ClientShoots client={c} type={type} brief={brief} days={d.days} onFail={fail} onCount={setProjCount} />
        </div>
      )}

      {/* Meeting: Calendly with their name and email already in. */}
      {tab === "meet" && (
        <div className="cprof-tabbody">
          <section className="cprof-card" id="meeting">
            <div className="cprof-cardhead"><h2>Book a meeting</h2>
              {!bookedCall && earlyCall && <CopyButton className="achip" text={callLink(inquiry.id)} label="Copy their call link" />}
            </div>
            {bookedCall
              ? <p className="gcard-meta"><strong>{callLabel(bookedCall)}</strong> · <a href="https://calendly.com/app/scheduled_events/user/me" target="_blank" rel="noreferrer">Open Calendly</a></p>
              : earlyCall ? <p className="gcard-meta">No call booked yet.</p> : null}
            {canBook
              ? <CalendlyBook name={c.name} email={c.email} phone={c.phone} address={(d.addresses || [])[0]?.address || ((d.discovery?.fields || []).find(([k]) => k === "Where are you?") || [])[1] || ""} sid={(d.discovery || inquiry || {}).id || ""} inline onBooked={() => setTimeout(() => window.location.reload(), 2500)} />
              : <p className="gcard-meta">Add their email in Settings first. Calendly sends the invite there.</p>}
          </section>
        </div>
      )}

      <div className={"cprof-cols" + (tab === "paper" ? " is-paper" : tab === "notes" ? " is-notes" : tab === "gals" ? " is-gals" : tab === "money" ? " is-money" : " is-hidden")}>
        {/* One section for everything that tells Brandon who they are
            (2026-12-04, Brandon: "this needs to be placed at the top of this
            page, in a section with the initial inquiry as well, plus their
            brief"). Three plain rows in one card, first on Forms. */}
        <section className="cprof-card cprof-top cprof-about" id="about">
          <div className="cprof-cardhead"><h2>About {c.name.split(" ")[0] || "them"}</h2></div>
          {!personalOnly && (
          <div className="cprof-sub">
            <div className="cprof-cardhead"><h3>Getting to know them</h3>
              {!isNoEmail(c.email) && <a className="achip achip-primary" href={`/portal/admin/clients/${c.id}/intake?step=know`}>{d.discovery ? "Edit with them" : "Fill in with them"}</a>}
            </div>
            {d.discovery
              ? <><p className="gcard-meta">Updated {fmt(d.discovery.updated_at || d.discovery.created_at)}</p><Answers item={d.discovery} title="Goals, struggles, interests" /></>
              : <p className="gcard-meta">Their goals, what&apos;s been hard, and what they want. Fill it in together. It ends with booking your next meeting in Calendly.</p>}
          </div>
          )}
          {/* Only when they sent something (2026-12-04, Brandon: "this might
              not even be necessary, no?"). Website inquiries land here by
              themselves; an empty row is just noise. */}
          {d.messages.length > 0 && (
          <div className="cprof-sub">
            <div className="cprof-cardhead"><h3>Initial inquiry{d.messages.length > 0 && <em className="cprof-count">{d.messages.length}</em>}</h3>
              <button type="button" className="achip" onClick={() => setPasting(!pasting)}>{pasting ? "Cancel" : "+ Paste an old one"}</button>
            </div>
            {pasting && (
              <form className="cprof-paste" onSubmit={addInquiry}>
                <textarea rows={6} required placeholder="Paste what they sent — the old form, the text, the email…" value={paste.text} onChange={(e) => setPaste({ ...paste, text: e.target.value })} />
                <div className="gcard-actions"><label className="gcard-meta">Sent on <input type="date" value={paste.date} onChange={(e) => setPaste({ ...paste, date: e.target.value })} /></label><button type="submit" className="abtn">Save</button></div>
              </form>
            )}
            {d.messages.length === 0 && !pasting && <p className="gcard-meta">Nothing on file yet — paste in what they first sent, if you have it.</p>}
            {d.messages.map((m, i) => <Answers key={m.id} item={m} title={`${m.summary || m.subject || m.kind} · ${fmt(m.created_at)}`} closed={i > 0} />)}
          </div>
          )}
          <div className="cprof-sub">
            <div className="cprof-cardhead"><h3>Their brief{d.intakes.length > 0 && <em className="cprof-count">{d.intakes.length}</em>}</h3>
              <div className="gcard-actions">
                {!isNoEmail(c.email) && <a className="achip" href={`/portal/admin/clients/${c.id}/intake?step=shoot`}>{d.intakes.length ? "Edit with them" : "Fill in with them"}</a>}
                <button type="button" className="achip" onClick={() => intakeSent("copy")}>Copy intake link</button>
                {c.phone && <button type="button" className="achip" onClick={() => intakeSent("sms")}>Text it</button>}
                <button type="button" className="achip" onClick={() => intakeSent("mail")}>Email it</button>
              </div>
            </div>
            {d.intakes.length === 0 && (
              <p className="gcard-meta">{d.intakeSent ? `Link sent ${fmt(d.intakeSent.created_at)} — nothing back yet.` : "Nothing yet — send them the link. Their answers feed the call sheet and the day plan."}</p>
            )}
            {brief && <p className="gcard-meta">Updated {fmt(brief.updated_at)} · {d.intakes[0]?.utm?.by === "brandon" ? "you filled it in together" : "they can edit it from their portal"}.</p>}
            {d.intakes.map((it, i) => <Answers key={it.id} item={it} title={`${TYPE_LABEL[typeOf(it.utm?.type)]} brief · ${fmt(it.updated_at || it.created_at)}${d.intakes.findIndex((x) => typeOf(x.utm?.type) === typeOf(it.utm?.type)) < i ? " (older)" : ""}`} closed={i > 0} />)}
          </div>
        </section>

        {/* Everything that gets signed (the agreements table: plan, upkeep,
            shoot agreements, and a quote once it is signed). 2026-12-01,
            Brandon: "all things that end up getting signed go here". First on
            Forms, across both columns, since 2026-12-02 ("move the Agreements
            card to the top of Forms"). */}
        <section className="cprof-card cprof-top" id="agreements">
          <div className="cprof-cardhead"><h2>Agreements{signs.length > 0 && <em className="cprof-count">{signs.length}</em>}</h2>
            <a className="achip" href={`/portal/admin/pay?client=${c.id}#agreement`}>+ Send an agreement</a>
          </div>
          {d.agreementsReady === false && <p className="sm-sqlhint">Run <code>supabase/agreements.sql</code> once and what they sign shows here.</p>}
          {d.agreementsReady !== false && (() => {
            const mine = signs.filter((a) => a.general);
            const signed = mine.find((a) => a.signed);
            const first = String(c.name || "").trim().split(/\s+/)[0] || "They";
            return (
              <div className="cprof-wa">
                <p className={"cprof-wa-line" + (signed ? " is-signed" : "")}>
                  {signed ? <><strong>Working agreement: signed.</strong> {signed.detail.replace(/^.*signed /, "Signed ")}.</>
                    : mine.length ? <><strong>Working agreement: not signed yet.</strong> The link is made. {first} has not signed it.</>
                    : <><strong>Working agreement: not signed yet.</strong> {first} has not signed anything with you.</>}
                </p>
                {!signed && !mine.length && !madeAg && <button type="button" className="achip achip-primary" onClick={sendWorkingAgreement}>Make the working agreement link</button>}
                {madeAg && (
                  <p className="cprof-wa-send">
                    <button type="button" className="achip" onClick={() => copy(madeAg.url, "Link")}>Copy link</button>
                    {c.phone && <a className="achip" href={`sms:${c.phone.replace(/[^\d+]/g, "")}&body=${encodeURIComponent(madeAg.copy.sms)}`}>Text it</a>}
                    {!isNoEmail(c.email) && <a className="achip" href={`mailto:${c.email}?subject=${encodeURIComponent(madeAg.copy.subject)}&body=${encodeURIComponent(madeAg.copy.body)}`}>Email it</a>}
                    <a className="achip" href={madeAg.url} target="_blank" rel="noreferrer">See what they see</a>
                  </p>
                )}
              </div>
            );
          })()}

          {signs.length > 0 && (
            <ul className="cprof-list cprof-signs">{signs.map((a) => (
              <li key={a.id}>
                <span className={"itag " + (a.tone === "done" ? "itag-booked" : a.tone === "part" ? "itag-contacted" : "")}>{a.status}</span>{" "}
                <strong>{a.title}</strong> <span className="gcard-meta">· {a.detail}</span>{" "}
                <a href={a.href} target="_blank" rel="noreferrer">Open</a>
                {a.planLine && <span className="gcard-meta cprof-planline"> · {a.planLine}</span>}
                {(a.planState === "active" || a.planState === "failed") && <button type="button" className="cprof-signdel" onClick={() => planStop(a, true)}>Stop this plan</button>}
                {a.planState === "stopping" && <button type="button" className="cprof-signdel" onClick={() => planStop(a, false)}>Keep it going</button>}
                {!a.paid && !a.plan && !a.general && <button type="button" className="cprof-signdel" onClick={() => setPaying(paying === a.id ? null : a.id)}>Mark paid</button>}
                {!a.paid && !(a.general && a.signed) && <button type="button" className="cprof-signdel" onClick={() => deleteAgreement(a)} aria-label={`Delete ${a.title}`}>Delete</button>}
                {paying === a.id && <PaidForm what={a.what || a.title} amount={a.amount} onSave={(f) => markPaid(a, f)} onCancel={() => setPaying(null)} />}
              </li>
            ))}</ul>
          )}
        </section>

        <div className="cprof-col cprof-ref">
          <InspoCard client={c} save={saveClient} />
          <BrandCard client={c} initial={d.brand} emailReady={emailReady} say={say} fail={fail} copy={copy} />
          <PlanCard client={c} brand={d.brand} />
        </div>

        <div className="cprof-col">
          <section className="cprof-card cprof-ntab" id="notes">
            <div className="cprof-cardhead"><h2>Notes with {c.name.split(" ")[0] || "them"}</h2><span className="gcard-meta">They see this on their portal · you both get an email per note</span></div>
            <NotesThread role="brandon" clientId={c.id} clientName={c.name} />
          </section>

          <section className="cprof-card">
            <div className="cprof-cardhead"><h2>Orientation call{d.calls.length > 0 && <em className="cprof-count">{d.calls.length}</em>}</h2>
              <button type="button" className="abtn" onClick={newCall}>+ New call sheet</button>
            </div>
            {d.calls.length === 0 && <p className="gcard-meta">No sheets yet — start one when you&apos;re on the call. Their brief sits beside each question.</p>}
            {d.calls.map((call) => (
              <CallSheet key={call.id} call={call} client={c} brief={brief} open={openCall === call.id} onToggle={() => setOpenCall(openCall === call.id ? null : call.id)} onDelete={() => deleteCall(call)} onError={fail} />
            ))}
          </section>

          <section className="cprof-card cprof-deliv cprof-gtab" id="galleries">
            <div className="cprof-cardhead"><h2>Galleries{d.galleries.length > 0 && <em className="cprof-count">{d.galleries.length}</em>}</h2>
              <a className="achip achip-primary" href={`/portal/admin?client=${c.id}`}>+ New gallery</a>
            </div>
            {/* Their Epidemic Sound invite link, right where the videos are
                handed over (also in Settings). Paste link saves in one tap. */}
            <div className="cprof-musicq" id="music">
              <strong>Music clearing link <em className={"cprof-musicq-state" + (c.inspo?.music ? " is-on" : "")}>{c.inspo?.music ? "On" : "Off"}</em></strong>
              <form className="cprof-quickform" key={c.inspo?.music || "none"} onSubmit={saveMusic}>
                <input name="music" type="url" inputMode="url" defaultValue={c.inspo?.music || ""} placeholder="https://www.epidemicsound.com/client-clearing/…" aria-label="Epidemic Sound invite link" />
                <button type="button" className="abtn" onClick={pasteMusic}>Paste link</button>
                <button type="submit" className="achip">Save</button>
              </form>
              <p className="gcard-meta" role="status">{error ? <span className="cform-error" role="alert">{error}</span> : flash ? flash : c.inspo?.music ? `${c.name.split(" ")[0] || "They"} can see the "Clear my video" button. The link lasts 30 days.` : "In Epidemic Sound: Settings, Safelist, Invites, Copy link. Then tap Paste link."}</p>
            </div>
            {d.galleries.length === 0 ? <p className="gcard-meta">None yet.</p> : (
              <ul className="cprof-list cprof-gals">{d.galleries.map((g) => (
                <li key={g.id + (g.shared ? "-s" : "")} className="cprof-gal">
                  {/* 2026-12-04, Brandon: "I should be able to click this entire
                      button and be taken to the gallery and to be able to see
                      the gallery's picture". The link stretches over the whole
                      row; Copy link, Email it and Edit sit on top of it. Email
                      it opens the gallery's Send tab ("there should be an
                      email button that takes you to the send an email page"). */}
                  <div className="cprof-galrow">
                    <span className="cprof-galpic" aria-hidden="true">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {g.coverUrl ? <img src={g.coverUrl} alt="" /> : <span>{String(g.title || "?").trim().charAt(0).toUpperCase()}</span>}
                    </span>
                    <span className="cprof-galtext">
                      <a className="cprof-gallink" href={`/portal/gallery/${g.id}`}>{g.title}</a>
                      <span className="gcard-meta">{g.media_count || 0} items{g.event_date ? ` · ${fmt(g.event_date)}` : ""}{g.shared ? " · shared with them" : ""}</span>
                    </span>
                    <span className="gcard-actions"><button type="button" className="achip" onClick={() => copy(`https://rothmediaco.com/g/${g.share_token}`, "Share link")}>Copy link</button><a className="achip" href={`/portal/admin/gallery/${g.id}?tab=send`}>Email it</a><a className="achip" href={`/portal/admin/gallery/${g.id}`}>Edit</a></span>
                  </div>
                  {!g.shared && <AfterDelivery gallery={g} client={c} type={type} say={say} fail={fail} />}
                </li>
              ))}</ul>
            )}
          </section>

          {d.cart && (
            <section className="cprof-card cprof-deliv cprof-mtab" id="cart">
              <div className="cprof-cardhead"><h2>In their cart</h2><span className="gcard-meta">Updated {fmt(d.cart.updated_at || d.cart.created_at)} · from their Shop page</span></div>
              {(d.cart.fields || []).length === 0 ? <p className="gcard-meta">Empty right now.</p> : (
                <ul className="cprof-list">{d.cart.fields.map(([k, v]) => <li key={k}><strong>{k}</strong> <span className="gcard-meta">· {v}</span></li>)}</ul>
              )}
            </section>
          )}

          {/* What they have right now: every bill and quote, first on the tab. */}
          <section className="cprof-card cprof-mtab" id="quotes">
            <div className="cprof-cardhead"><h2>Bills and quotes{bills.length + quotes.length > 0 && <em className="cprof-count">{bills.length + quotes.length}</em>}</h2>
              <a className="achip" href={quoteHref}>+ Build a quote</a>
            </div>
            {bills.length + quotes.length === 0 && <p className="gcard-meta">Nothing sent yet. Tap a price under Quick bill, or build a quote.</p>}
            {bills.length + quotes.length > 0 && (
              <ul className="cprof-list cprof-signs cprof-sent">
                {bills.map((a) => (
                  <li key={a.id}>
                    <span className={"itag " + (a.tone === "done" ? "itag-booked" : a.tone === "part" ? "itag-contacted" : "")}>{a.status}</span>{" "}
                    <strong>{a.what || "Bill"}</strong> <span className="gcard-meta">· {a.detail}</span>{" "}
                    <a href={a.href} target="_blank" rel="noreferrer">Open</a>
                    {!a.paid && <button type="button" className="cprof-signdel" onClick={() => setPaying(paying === a.id ? null : a.id)}>Mark paid</button>}
                    {!a.paid && <button type="button" className="cprof-signdel" onClick={() => deleteAgreement(a)} aria-label={`Delete the bill for ${a.what || a.title}`}>Delete</button>}
                    {paying === a.id && <PaidForm what={a.what || a.title} amount={a.amount} onSave={(f) => markPaid(a, f)} onCancel={() => setPaying(null)} />}
                  </li>
                ))}
                {quotes.map((q) => (
                  <li key={q.id}>
                    <span className={"itag " + (q.status === "paid" ? "itag-booked" : q.status === "signed" ? "itag-contacted" : "")}>{quoteState(q)}</span>{" "}
                    <strong>Quote</strong> <span className="gcard-meta">· {q.summary} · sent {fmt(q.created_at)}</span>{" "}
                    {q.token && <a href={"/q/" + q.token} target="_blank" rel="noreferrer">Open</a>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <QuickBill
            client={c}
            noEmail={isNoEmail(c.email)}
            onMade={(b) => setD((x) => ({
              ...x,
              agreements: [{ id: b.id, bill: true, what: b.what, title: b.what, status: "Waiting on payment", tone: "", detail: `${usd(Math.round(b.total * 100))} · sent just now`, href: b.url, paid: false, signed: false, owed: Math.round(b.total * 100) }, ...(x.agreements || [])],
            }))}
          />
          <section className="cprof-card cprof-deliv cprof-mtab" id="money">
            <div className="cprof-cardhead"><h2>Payments{bookings.length + d.payments.length > 0 && <em className="cprof-count">{bookings.length + d.payments.length}</em>}</h2>
              {owedCents > 0 && <span className="gcard-meta">{usd(owedCents)} still due</span>}
            </div>
            {d.bookingsReady === false && <p className="sm-sqlhint">Bookings aren&apos;t set up yet — run <code>supabase/bookings.sql</code> once and what they pay through the site shows here.</p>}
            {d.bookingsReady !== false && bookings.length === 0 && d.payments.length === 0 && <p className="gcard-meta">Nothing paid through the site under {c.email} yet.</p>}
            {bookings.length > 0 && <BalanceList rows={bookings} showName={false} />}
            {d.payments.length > 0 && (
              <>
                {bookings.length > 0 && <div className="kick-sm">Recorded by hand</div>}
                <ul className="cprof-list">{d.payments.map((p) => <li key={p.id}><strong>{money(p.amount_cents)}</strong> <span className="gcard-meta">· {fmt(p.paid_on)}{p.note ? ` · ${p.note}` : ""}</span></li>)}</ul>
              </>
            )}
          </section>
          {/* The Friend code card sat here. 2026-12-04, Brandon: "get rid of
              friend code for now." The referral program itself still runs. */}
        </div>
      </div>

      {/* Settings (2026-11-16, Brandon: "a settings box with the delete, their
          password stuff and other profile stuff"). Its own tab since 2026-11-17
          (Brandon: "this shouldn't be in their galleries section"): contact
          details, their login, and Delete at the very bottom. */}
      {tab === "settings" && (
        <div className="cprof-tabbody">
          <AddressBook list={d.addresses || []} copy={copy} clientId={c.id} onFail={fail} onChange={(addresses) => setD((x) => ({ ...x, addresses }))} />
          <div className="cprof-type">
            <span className="kick-sm" id="cprof-type-label">Questions to use</span>
            {TYPES.map((t) => <button key={t.id} type="button" aria-pressed={type === t.id} aria-describedby="cprof-type-hint" className={"ifilter" + (type === t.id ? " is-on" : "")} onClick={() => setType(t.id)}>{t.label}</button>)}
            <p className="sm-typehint" id="cprof-type-hint" title="Not a saved setting — it starts on whatever their last intake, call sheet or shoot was.">For the intake link, new call sheets and new shoots.</p>
          </div>
        </div>
      )}
      {tab === "settings" && (
      <section className="cprof-card cprof-settings" id="settings" aria-labelledby="cprof-settings-h">
        <div className="cprof-cardhead"><h2 id="cprof-settings-h">Settings</h2><span className="gcard-meta">Their details, their login, and deleting them</span></div>

        <div className="cprof-set">
          <h3>Contact details</h3>
          <form className="client-edit" key={`${c.name}-${c.email}-${c.phone}`} onSubmit={saveForm}>
            <div className="client-fields">
              <label>Name<input name="name" defaultValue={c.name} /></label>
              <label>Email<input name="email" type="email" placeholder="Add when you have it" defaultValue={isNoEmail(c.email) ? "" : c.email} /></label>
              <label>Phone<input name="phone" defaultValue={c.phone} /></label>
            </div>
            <label className="client-notes">Short description<textarea name="notes" rows={2} defaultValue={c.notes} placeholder="Who they are in a line — the bakery on Elmira St, gluten-free, owner Kaci…" /></label>
            <div className="gcard-actions"><button type="submit" className="abtn">Save details</button>{flash && <span className="cprof-setflash" role="status">{flash}</span>}{error && <span className="cform-error" role="alert">{error}</span>}</div>
          </form>
        </div>

        {/* 2026-12-14: their website from The Local Spot. With an address
            here, their portal home shows a "View your website" button. */}
        <div className="cprof-set">
          <h3>Their website</h3>
          <p className="gcard-meta">The site you built for them in The Local Spot. Paste its address and {c.name.split(" ")[0] || "they"} get a &ldquo;View your website&rdquo; button on their page. Clear the box and Save to take it off.</p>
          <form className="cprof-quickform" key={c.inspo?.website || "none"} onSubmit={saveWebsite}>
            <input name="website" type="text" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} defaultValue={c.inspo?.website || ""} placeholder="Paste their site's address" aria-label="Their website address" />
            <button type="submit" className="abtn">Save</button>
          </form>
          <p className="gcard-meta" role="status">{c.inspo?.website ? <>On: the button is showing on their page. <a className="cprof-sitelink" href={c.inspo.website} target="_blank" rel="noopener noreferrer">Open it ↗</a></> : "Off: no website button on their page yet."}</p>
        </div>

        {/* 2026-12-08, Brandon: "put this link as a button somewhere on our
            clients' page ... extremely simple for them". One box: their
            Epidemic Sound invite link. With a link in it, their portal home
            shows "Clear my video". */}
        <div className="cprof-set">
          <h3>Music clearing link</h3>
          <p className="gcard-meta">For clients who post your videos. In Epidemic Sound: Settings, Safelist, Invites, Create invite link, Copy link. Paste it here and {c.name.split(" ")[0] || "they"} get a &ldquo;Clear my video&rdquo; button on their page. The link lasts 30 days.</p>
          <form className="cprof-quickform" key={c.inspo?.music || "none"} onSubmit={saveMusic}>
            <input name="music" type="url" inputMode="url" defaultValue={c.inspo?.music || ""} placeholder="https://www.epidemicsound.com/client-clearing/…" aria-label="Epidemic Sound invite link" />
            <button type="submit" className="abtn">Save</button>
            {error && <span className="cform-error" role="alert">{error}</span>}
          </form>
          <p className="gcard-meta" role="status">{c.inspo?.music ? "On: the button is showing on their page." : "Off: no button on their page yet."}</p>
        </div>

        <div className="cprof-set" id="login">
          <div className="cprof-sethead"><h3>Login &amp; password</h3><button type="button" className="achip" onClick={() => copy("https://rothmediaco.com/portal", "Portal link")}>Copy portal link</button></div>
          <ClientLogin key={c.email} client={c} account={d.account} onSaved={(account) => setD((x) => ({ ...x, account }))} />
        </div>

        <div className="cprof-set cprof-danger">
          <h3>Delete this client</h3>
          {d.galleries.filter((g) => !g.shared).length > 0 ? (
            <p className="gcard-meta">{c.name || "This client"} owns {d.galleries.filter((g) => !g.shared).length} {d.galleries.filter((g) => !g.shared).length === 1 ? "gallery" : "galleries"}. Delete or move those first (Galleries tab), then you can delete the client.</p>
          ) : (
            <p className="gcard-meta">Takes {c.name || "them"} off your client list and deletes their login. This can&rsquo;t be undone.</p>
          )}
          <div><button type="button" className="abtn cprof-delete" disabled={deleting || d.galleries.filter((g) => !g.shared).length > 0} onClick={removeClient}>{deleting ? "Deleting…" : `Delete ${c.name || "this client"}`}</button></div>
        </div>
      </section>
      )}
    </div>
  );
}

// Mark paid: how they paid, the check number and the day it came in.
// Check and today are already picked, so a check is: type the number, tap Save.
function PaidForm({ what, amount, onSave, onCancel }) {
  const day = localDay(); // the day on his phone, not in London
  const [f, setF] = useState({ method: "check", ref: "", date: day });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form className="cprof-paidform" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onSave(f); setBusy(false); }}>
      <span className="gcard-meta">{what}{amount ? ` · ${amount}` : ""} — paid outside the site</span>
      <span className="cprof-paidrow">
        <select value={f.method} onChange={set("method")} aria-label="How they paid">{Object.entries(PAY_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {f.method !== "cash" && <input value={f.ref} onChange={set("ref")} placeholder={f.method === "check" ? "Check number" : "Note (optional)"} aria-label={f.method === "check" ? "Check number" : "Note"} maxLength={40} inputMode={f.method === "check" ? "numeric" : "text"} autoFocus />}
        <input type="date" value={f.date} max={day} onChange={set("date")} aria-label="Day it came in" />
        <button type="submit" className="abtn" disabled={busy}>{busy ? "Saving…" : "Save as paid"}</button>
        <button type="button" className="achip" onClick={onCancel}>Cancel</button>
      </span>
    </form>
  );
}

// One small box and a Save button, for the quick info at the top of the page.
function QuickForm({ label, placeholder, type = "text", start = "", onSave, onCancel }) {
  const [v, setV] = useState(start);
  return (
    <form className="cprof-quickform" onSubmit={(e) => { e.preventDefault(); onSave(v.trim()); }}>
      <input type={type} value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={label} autoFocus />
      <button type="submit" className="abtn">Save</button>
      <button type="button" className="achip" onClick={onCancel}>Cancel</button>
    </form>
  );
}

function Answers({ item, title, closed = false }) {
  const [open, setOpen] = useState(!closed);
  const fields = (item.fields || []).filter(([k]) => k !== "for");
  return (
    <div className="cprof-answers">
      <button type="button" className="cprof-toggle" onClick={() => setOpen(!open)} aria-expanded={open}><span className="cprof-toggle-text">{title}</span></button>
      {open && (
        <dl>
          {fields.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{String(v)}</dd></div>)}
          {item.notes && <div><dt>Notes</dt><dd>{item.notes}</dd></div>}
        </dl>
      )}
    </div>
  );
}

// One call sheet: prompts + checks + notes, saved whole on every change (debounced).
function CallSheet({ call, client, brief, open, onToggle, onDelete, onError }) {
  const type = typeOf(call.utm?.type);
  const def = CALL[type];
  const theirs = brief && brief.type === type ? brief.answers : (brief?.answers || {});
  const required = new Set(INTAKE[type].filter((q) => !q.opt).map((q) => q.q));
  const [answers, setAnswers] = useState(Object.fromEntries((call.fields || []).map(([q, a]) => [q, a])));
  const [checks, setChecks] = useState(call.utm?.checks || {});
  const [notes, setNotes] = useState(call.notes || "");
  const [callDate, setCallDate] = useState(call.utm?.call_date || today());
  const [followUp, setFollowUp] = useState(call.utm?.follow_up || "");
  const [state, setState] = useState("saved"); // saved | dirty | saving
  const timer = useRef(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setState("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setState("saving");
      try {
        await fetch("/api/admin/clients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "call-save", id: call.id, email: client.email, name: client.name, phone: client.phone, type, answers, checks, notes, callDate, followUp }) }).then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Save failed"); });
        setState("saved");
      } catch (err) { setState("dirty"); onError(err); }
    }, 700);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, checks, notes, callDate, followUp]);

  const done = def.checks.filter((k) => checks[k]).length;
  return (
    <div className={"callsheet" + (open ? " is-open" : "")}>
      <button type="button" className="cprof-toggle" onClick={onToggle} aria-expanded={open}>
        <span className="cprof-toggle-text">{TYPE_LABEL[type]} call · {fmt(callDate)} <span className="gcard-meta">· {done}/{def.checks.length} ticked</span></span>
      </button>
      {open && (
        <div className="callsheet-body">
          <div className="callsheet-meta">
            <label>Call date<input type="date" value={callDate} onChange={(e) => setCallDate(e.target.value)} /></label>
            <label>Follow up by<input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} /></label>
            <span className={`callsheet-state is-${state}`}>{state === "saved" ? "Saved ✓" : state === "saving" ? "Saving…" : "Unsaved"}</span>
          </div>
          <div className="callsheet-checks">
            {def.checks.map((k) => (
              <label key={k} className={"achip" + (checks[k] ? " is-done" : "")}><input type="checkbox" checked={!!checks[k]} onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })} /> {k}</label>
            ))}
          </div>
          {def.sections.map((sec) => (
            <div key={sec.title} className="callsheet-sec">
              <div className="kick-sm">{sec.title}{sec.brief ? <span className="gcard-meta"> · their brief on the left, your notes on the right</span> : null}</div>
              {sec.brief && !brief && <p className="gcard-meta">No brief yet — ask each one on the call, or send them the link.</p>}
              {sec.prompts.map((q) => {
                const a = sec.brief ? theirs[q] : undefined;
                const gap = sec.brief && !a && required.has(q);
                return (
                  <label key={q} className={"callsheet-q" + (sec.brief ? " callsheet-q--brief" : "") + (gap ? " is-gap" : "")}>
                    <span>{q}</span>
                    {sec.brief && <span className="callsheet-theirs">{a ? a : gap ? "Not captured — ask" : "—"}</span>}
                    <textarea rows={sec.brief ? 1 : 2} placeholder={sec.brief ? "What came up on the call" : ""} value={answers[q] || ""} onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })} />
                  </label>
                );
              })}
            </div>
          ))}
          <label className="callsheet-q"><span>Anything else</span><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <div className="gcard-actions"><button type="button" className="achip achip-danger" onClick={onDelete}>Delete sheet</button></div>
        </div>
      )}
    </div>
  );
}

// After delivery, per gallery: Sent → Review asked → Friend code sent →
// Rebook nudge. The next step is the one lit up; the words are Brandon's
// approved pitch copy, opened in his own Messages/Mail; a tap stamps it.
// The symbol beside each tab name (components/LineIcon.js).
const TAB_ICON = { shoots: "camera", paper: "page", notes: "pencil", gals: "image", money: "dollar", settings: "sliders", meet: "calendar" };

function AfterDelivery({ gallery: g, client: c, type, say, fail }) {
  const [stamps, setStamps] = useState({ referral_sent_at: g.referral_sent_at || null, rebook_nudged_at: g.rebook_nudged_at || null });
  const gg = { ...g, ...stamps };
  const due = dueFor(gg);
  const has = (k) => Boolean(gg[STEPS.find((st) => st.key === k).at]);
  const phone = c.phone ? c.phone.replace(/[^\d+]/g, "") : "";
  const noEmail = isNoEmail(c.email);
  async function mark(field, undo = false) {
    try {
      const r = await api("/api/admin/gallery", { action: "mark", galleryId: g.id, field, undo });
      setStamps((x) => ({ ...x, [field === "referral" ? "referral_sent_at" : "rebook_nudged_at"]: r.at }));
      say(undo ? "Unmarked" : "Marked sent ✓");
    } catch (err) { fail(err); }
  }
  const sendLinks = (text, subject) => (
    <>
      {phone && <a className="achip" href={`sms:${phone}&body=${encodeURIComponent(text)}`}>Text it</a>}
      {!noEmail && <a className="achip" href={`mailto:${c.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}>Email it</a>}
    </>
  );
  if (!g.ready_sent_at) return <p className="cprof-chain gcard-meta">Not sent to them yet. Tap Email it when it is ready.</p>;
  return (
    <div className="cprof-chain">
      <ol className="cprof-chainsteps">
        {STEPS.map((st) => <li key={st.key} className={has(st.key) ? "is-done" : due?.step === st.key ? "is-due" : ""}>{has(st.key) ? "✓ " : ""}{st.label}{has(st.key) ? ` ${fmt(gg[st.at])}` : ""}</li>)}
      </ol>
      {due?.step === "review" && <span className="cprof-chainact"><ReviewButton galleryId={g.id} clientEmail={noEmail ? "" : c.email} requestedAt={g.review_requested_at} /></span>}
      {due?.step === "referral" && (
        <span className="cprof-chainact">
          {c.referral_code ? sendLinks(referralText(c.referral_code, type), "$100 for a friend") : <span className="gcard-meta">No friend code yet — reload the page once they've booked.</span>}
          <button type="button" className="achip" onClick={() => mark("referral")}>Mark sent</button>
        </span>
      )}
      {due?.step === "rebook" && (
        <span className="cprof-chainact">
          {sendLinks(rebookText(c.name, type, g.event_date), "Next year?")}
          <button type="button" className="achip" onClick={() => mark("rebook")}>Mark sent</button>
        </span>
      )}
      {!due && has("rebook") && <span className="gcard-meta">Chain complete.</span>}
    </div>
  );
}

// Brand palette (docs/BRAND-PALETTE-SPEC.md): where they are, the invite,
// and the way into the full palette + the printable brand sheet.
function BrandCard({ client: c, initial, emailReady, say, fail, copy }) {
  const [b, setB] = useState(initial || { ready: false });
  const [busy, setBusy] = useState(false);
  const base = `/portal/admin/clients/${c.id}/brand`;
  const noEmail = isNoEmail(c.email);
  async function ensure() {
    const r = await api("/api/admin/brand", { action: "ensure", clientId: c.id });
    if (!b.palette) setB({ ...b, palette: { created_at: new Date().toISOString() }, progress: b.progress || null });
    return r;
  }
  async function send() {
    if (!confirmTap(`Email ${c.email} a button that opens their brand palette? You get a copy.`)) return;
    setBusy(true);
    try { const r = await api("/api/admin/brand", { action: "invite", clientId: c.id }); setB((x) => ({ ...x, palette: { ...(x.palette || {}), invited_at: r.invited_at } })); say("Brand palette sent"); } catch (err) { fail(err); }
    setBusy(false);
  }
  async function link(how) {
    setBusy(true);
    try {
      const r = await ensure();
      const first = c.name.split(" ")[0] || "";
      if (how === "copy") await copy(r.link, "Brand palette link");
      if (how === "sms") openContact(`sms:${c.phone.replace(/[^\d+]/g, "")}&body=${encodeURIComponent(`Hi ${first} — here's your brand palette: logo, colors, look and goals. The essentials take about ten minutes and it saves as you go: ${r.link}`)}`);
      if (how === "open") window.location.href = base;
    } catch (err) { fail(err); }
    setBusy(false);
  }
  const p = b.progress;
  return (
    <section className="cprof-card">
      <div className="cprof-cardhead"><h2>Brand palette</h2>
        {b.palette && (
          <div className="gcard-actions">
            <a className="achip" href={base}>Open palette</a>
            <a className="achip" href={`${base}/sheet`} target="_blank" rel="noreferrer">Brand sheet ↗</a>
          </div>
        )}
      </div>
      {!b.ready && <p className="sm-sqlhint">Brand palettes aren&apos;t set up yet — run <code>supabase/brand.sql</code> once (it&apos;s also in <code>00-all.sql</code>) and this card switches on.</p>}
      {b.ready && !b.palette && <p className="gcard-meta">Logo, colors, vibe and goals — one record per business. Open one, then send it.</p>}
      {b.ready && b.palette && (
        <div className="cprof-brand">
          {b.logo && <img src={b.logo} alt="" className="cprof-brand-logo" />}
          <p className="gcard-meta">
            {p ? <><strong>Essentials {p.done}/{p.of}</strong> · deep dive {p.deep}%</> : "Opened — nothing filled in yet"}
            {b.palette.updated_at && b.palette.updated_by ? ` · updated ${fmt(b.palette.updated_at)} by ${b.palette.updated_by === "client" ? "them" : "you"}` : ""}
            {b.palette.invited_at ? ` · sent ${fmt(b.palette.invited_at)}` : " · not sent yet"}
          </p>
        </div>
      )}
      {b.ready && (
        <div className="gcard-actions">
          {!b.palette && <button type="button" className="achip" disabled={busy} onClick={() => link("open")}>Open a palette</button>}
          <button type="button" className="abtn" disabled={busy || noEmail || !emailReady} title={noEmail ? "No email on file — copy the link and text it" : !emailReady ? "Email isn't set up on this server" : ""} onClick={send}>{b.palette?.invited_at ? "Send again" : "Send brand palette"}</button>
          <button type="button" className="achip" disabled={busy} onClick={() => link("copy")}>Copy link</button>
          {c.phone && <button type="button" className="achip" disabled={busy} onClick={() => link("sms")}>Text it</button>}
        </div>
      )}
    </section>
  );
}

// Content plan (components/ContentPlanEditor.js): the reels and promos
// you'll make for a business, drafted with Claude, published to their portal.
function PlanCard({ client: c, brand }) {
  const p = brand?.plan;
  if (!brand?.ready) return null;
  return (
    <section className="cprof-card">
      <div className="cprof-cardhead"><h2>Content</h2>
        <div className="gcard-actions"><a className="abtn" href={`/portal/admin/clients/${c.id}/months`}>Months (retainer)</a><a className="achip" href={`/portal/admin/clients/${c.id}/plan`}>{p?.items ? "One-off plan" : "One-off plan"}</a></div>
      </div>
      <p className="gcard-meta is-wrap">
        {!p?.items
          ? "Month by month: the lineup, its status, the price and the pay link — on their portal. Or a one-off plan."
          : <><strong>{p.items} item{p.items === 1 ? "" : "s"}</strong>{p.published ? ` · on their portal since ${fmt(p.published_at)}` : " · draft, not on their portal yet"}</>}
      </p>
    </section>
  );
}

// Inspo: reference links (reels, videos, sites) and a scratch note for this
// client. Private — nothing here reaches their portal. Saved on the client
// row as jsonb so it travels with the profile.
function InspoCard({ client: c, save }) {
  const init = c.inspo && typeof c.inspo === "object" ? c.inspo : {};
  const [links, setLinks] = useState(Array.isArray(init.links) ? init.links : []);
  const [notes, setNotes] = useState(init.notes || "");
  const [draft, setDraft] = useState({ url: "", note: "" });
  const [dirty, setDirty] = useState(false);
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
  const persist = async (next) => { await save({ inspo: next }); setDirty(false); };
  const addLink = async (e) => {
    e.preventDefault();
    const url = draft.url.trim();
    if (!url && !draft.note.trim()) return;
    const l = { url, label: url ? host(url) : "", note: draft.note.trim() };
    const next = { links: [l, ...links], notes };
    setLinks(next.links); setDraft({ url: "", note: "" });
    await persist(next);
  };
  const removeLink = async (i) => {
    const next = { links: links.filter((_, j) => j !== i), notes };
    setLinks(next.links);
    await persist(next);
  };
  return (
    <section className="cprof-card cprof-ntab" id="inspo">
      <div className="cprof-cardhead"><h2>Private notes &amp; inspo{links.length > 0 && <em className="cprof-count">{links.length}</em>}</h2><span className="gcard-meta">Only you see this · reels, videos, sites, ideas</span></div>
      <form onSubmit={addLink} className="cprof-inspo-add">
        <input type="url" inputMode="url" placeholder="Paste a link (reel, YouTube, site)…" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
        <input type="text" placeholder="Why it's good / what to steal" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
        <button type="submit" className="abtn" disabled={!draft.url.trim() && !draft.note.trim()}>Add</button>
      </form>
      {links.length > 0 && (
        <ul className="cprof-inspo-list">
          {links.map((l, i) => (
            <li key={`${l.url}-${i}`}>
              {l.url ? <a href={l.url} target="_blank" rel="noopener noreferrer">{l.label || host(l.url)}</a> : <span>Note</span>}
              {l.note && <span className="gcard-meta"> — {l.note}</span>}
              <button type="button" className="achip" aria-label="Remove" onClick={() => removeLink(i)}>×</button>
            </li>
          ))}
        </ul>
      )}
      <label className="client-notes">Ideas &amp; notes
        <textarea rows={3} value={notes} placeholder="Shot ideas, angles, hooks, things they said they liked…" onChange={(e) => { setNotes(e.target.value); setDirty(true); }} />
      </label>
      {dirty && <div><button type="button" className="abtn" onClick={() => persist({ links, notes })}>Save notes</button></div>}
    </section>
  );
}

// Where they shoot (lib/client-addresses.js): every place from their briefs,
// shoot days and the Shoots calendar, newest first. Directions opens Google
// Maps (the Maps app on a phone).
// Remove (2026-11-15): takes a place off this client's list (Brandon: "I need
// to be able to delete some of these"). It only hides it — the shoot day keeps
// its "Where" — and the line that replaces it has an Undo.
function AddressBook({ list, copy, clientId, onFail, onChange }) {
  const [all, setAll] = useState(false);
  const [gone, setGone] = useState(null); // { item, index } — the last one removed
  const [busy, setBusy] = useState(false);
  // Add a place by hand (2026-11-17): it joins their bank, and New shoot
  // offers it when this client is picked.
  const [adding, setAdding] = useState(false);
  const [place, setPlace] = useState({ label: "", address: "" });
  const shown = all ? list : list.slice(0, 3);
  const add = async (e) => {
    e.preventDefault();
    if (busy || place.address.trim().length < 3) return;
    setBusy(true);
    try {
      const j = await api("/api/admin/clients", { action: "address-add", id: clientId, address: place.address, label: place.label });
      onChange(j.addresses || list); setPlace({ label: "", address: "" }); setAdding(false);
    } catch (err) { onFail(err); }
    setBusy(false);
  };
  const remove = async (a) => {
    if (busy) return;
    setBusy(true);
    try {
      await api("/api/admin/clients", { action: "address-hide", id: clientId, address: a.address });
      setGone({ item: a, index: list.indexOf(a) });
      onChange(list.filter((x) => x !== a));
    } catch (err) { onFail(err); }
    setBusy(false);
  };
  const undo = async () => {
    if (busy || !gone) return;
    setBusy(true);
    try {
      await api("/api/admin/clients", { action: "address-hide", id: clientId, address: gone.item.address, undo: true, restore: gone.item.mine ? { label: gone.item.label, address: gone.item.address } : null });
      const next = [...list]; next.splice(Math.min(gone.index, next.length), 0, gone.item);
      onChange(next); setGone(null);
    } catch (err) { onFail(err); }
    setBusy(false);
  };
  return (
    <section className="cprof-card cprof-addrs" aria-labelledby="cprof-addrs-h">
      <div className="cprof-cardhead"><h2 id="cprof-addrs-h">Addresses<em className="cprof-count">{list.length}</em></h2><button type="button" className="achip" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? "Close" : "+ Add a place"}</button></div>
      {adding && (
        <form className="cprof-addr-add" onSubmit={add}>
          <label>Address or place<AddressInput value={place.address} onChange={(v) => setPlace((x) => ({ ...x, address: v }))} placeholder="Type a place or address" /></label>
          <label>What to call it (optional)<input value={place.label} onChange={(e) => setPlace((x) => ({ ...x, label: e.target.value }))} placeholder="The shop, the farm, home" maxLength={60} /></label>
          <button type="submit" className="abtn" disabled={busy || place.address.trim().length < 3}>{busy ? "Saving…" : "Save this place"}</button>
        </form>
      )}
      {list.length === 0 && !adding && <p className="gcard-meta">No places saved yet.</p>}
      {gone && <p className="cprof-addr-gone" role="status">Removed “{gone.item.address}”. <button type="button" className="achip" onClick={undo} disabled={busy}>Undo</button></p>}
      <ul className="cprof-addr-list">
        {shown.map((a) => (
          <li key={a.address}>
            <span className="cprof-addr-main"><strong>{a.label ? `${a.label} · ` : ""}{a.address}</strong><em>{a.from.join(" · ")}</em></span>
            <span className="gcard-actions">
              <a className="abtn" href={directionsUrl(a.address)} target="_blank" rel="noopener noreferrer">Directions →</a>
              <button type="button" className="achip" onClick={() => copy(a.address, "Address")}>Copy</button>
              <button type="button" className="achip cprof-addr-x" onClick={() => remove(a)} disabled={busy} aria-label={`Remove ${a.address} from this list`}>Remove</button>
            </span>
          </li>
        ))}
      </ul>
      {list.length > 3 && <button type="button" className="achip" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${list.length}`}</button>}
    </section>
  );
}
