"use client";

// "Email it" on a bill, an agreement or a proposal (2026-12-23). Tap it to see
// the email, change the words if you like, then Send. It goes from
// brandon@rothventures.co with the PDF attached; nothing goes before Send.

import { useState } from "react";

async function api(payload) {
  const res = await fetch("/api/admin/paper", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

// id: an agreements row (a bill or an agreement) · quote: a proposal
export default function EmailPaper({ id = "", quote = "", className = "achip", label = "Email it", onSent = null }) {
  const which = quote ? { quote } : { id };
  const [open, setOpen] = useState(false);
  const [mail, setMail] = useState(null);
  const [busy, setBusy] = useState("");
  const [sent, setSent] = useState("");
  const [err, setErr] = useState("");

  async function toggle() {
    if (open) { setOpen(false); return; }
    // Always a fresh look: it may have been signed or paid since.
    setOpen(true); setMail(null); setSent(""); setErr(""); setBusy("load");
    try { setMail(await api({ action: "preview", ...which })); } catch (e) { setErr(e.message); } finally { setBusy(""); }
  }
  async function send() {
    if (busy) return;
    setBusy("send"); setErr("");
    try { setSent((await api({ action: "send", ...which, subject: mail.subject, body: mail.body })).sent); if (onSent) onSent(); } catch (e) { setErr(e.message); } finally { setBusy(""); }
  }

  return (
    <>
      <button type="button" className={className} onClick={toggle} aria-expanded={open}>{open ? "Close email" : label}</button>
      {open && (
        <div className="sendp epaper" role="region" aria-label="The email">
          {busy === "load" && <p className="gcard-meta">Writing the email…</p>}
          {sent ? <p className="gcard-meta" role="status"><strong>Sent to {sent}.</strong> You are copied on it.</p> : mail && (
            <>
              <p className="gcard-meta">To <strong>{mail.to}</strong>, from brandon@rothventures.co</p>
              <label className="cpn-f"><span>Subject</span><textarea className="epaper-subject" rows={2} value={mail.subject} onChange={(e) => setMail({ ...mail, subject: e.target.value.replace(/\s*\n\s*/g, " ") })} maxLength={200} /></label>
              <label className="cpn-f"><span>Your words</span><textarea rows={9} value={mail.body} onChange={(e) => setMail({ ...mail, body: e.target.value })} maxLength={4000} /></label>
              <p className="gcard-meta">Under your words: a button that says &quot;{mail.button}&quot;, then your name, email and number.</p>
              {mail.files.length > 0 && <p className="gcard-meta">Attached: {mail.files.map((f, i) => <span key={f.href}>{i > 0 && ", "}<a href={f.href} target="_blank" rel="noreferrer">{f.name}</a></span>)}</p>}
              <div className="gcard-actions"><button type="button" className="abtn" onClick={send} disabled={busy === "send"}>{busy === "send" ? "Sending…" : "Send it"}</button></div>
            </>
          )}
          {err && <p className="cform-error" role="alert">{err}</p>}
        </div>
      )}
    </>
  );
}
