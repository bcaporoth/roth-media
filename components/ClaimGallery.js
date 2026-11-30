"use client";

import { useState } from "react";

// "Make this gallery yours" (2026-11-30). Shown on a shared gallery only when
// it was opened from the claim link Brandon sent (lib/gallery-claim.js) and
// the gallery's client has no email yet. They type their email once; after
// that the gallery is under their email and the box offers the normal
// first-time login setup.
export default function ClaimGallery({ token, code, name = "" }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null); // { email, setup }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/gallery/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, code, email }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't save that. Please try again.");
      setDone({ email: email.trim().toLowerCase(), setup: j.setup });
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="gal-claim cx-wrap is-done" aria-live="polite">
        <p className="cx-kick sh-accent">It&apos;s yours</p>
        <h2 className="gal-claim-title">This gallery is saved under {done.email}.</h2>
        <p className="gal-claim-text">Set up your login and it will be in your account when you sign in.</p>
        <a className="cx-btn cx-btn--light cx-btn--lg" href={done.setup}>Set up my login</a>
      </section>
    );
  }

  return (
    <section className="gal-claim cx-wrap" aria-labelledby="gal-claim-h">
      <p className="cx-kick sh-accent">{name ? `For ${name}` : "For you"}</p>
      <h2 id="gal-claim-h" className="gal-claim-title">Make this gallery yours.</h2>
      <p className="gal-claim-text">Add your email and this gallery is saved to your own account. You can sign in and find it there.</p>
      <form className="gal-claim-form" onSubmit={submit}>
        <label className="gal-claim-label" htmlFor="gal-claim-email">Your email</label>
        <input id="gal-claim-email" className="gal-claim-input" type="email" name="email" autoComplete="email" inputMode="email" required placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button type="submit" className="cx-btn cx-btn--light cx-btn--lg" disabled={busy}>{busy ? "Saving…" : "Claim my gallery"}</button>
      </form>
      {err && <p className="gal-claim-err" role="alert">{err}</p>}
    </section>
  );
}
