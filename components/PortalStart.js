"use client";

// The one screen behind an invite link: their email is already there, they
// choose a password, and they land on their page (lib/portal-invite.js).

import { useState } from "react";
import { createSupabaseBrowser } from "../lib/supabase-browser";

export default function PortalStart({ k, email, next = "" }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    if (password.length < 8) { setError("Make it at least 8 characters."); return; }
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/portal/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: k, password }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "That did not save. Try again.");
      const { error: err } = await createSupabaseBrowser().auth.signInWithPassword({ email: json.email, password });
      // The password is saved either way; if the sign-in hiccups, the sign-in page takes it from here.
      window.location.assign(err ? `/portal?email=${encodeURIComponent(json.email)}${next ? `&next=${encodeURIComponent(next)}` : ""}` : next || "/portal");
    } catch (err) {
      setBusy(false);
      setError(err.message);
    }
  }

  return (
    <form className="cx-form pt-form pt-desk" onSubmit={save}>
      <div className="cx-field">
        <label className="cx-label" htmlFor="ps-email">Your email</label>
        <input id="ps-email" className="cx-input" type="email" value={email} readOnly autoComplete="username" />
      </div>
      <div className="cx-field">
        <label className="cx-label" htmlFor="ps-password">Choose a password</label>
        <div className="pt-pw">
          <input id="ps-password" className="cx-input" type={show ? "text" : "password"} placeholder="At least 8 characters" value={password}
            onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} maxLength={72} required autoFocus />
          <button type="button" className="pt-pw-toggle" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
        </div>
      </div>
      <button type="submit" className="cx-btn cx-btn--light cx-btn--lg cx-btn--block" disabled={busy}>{busy ? "Opening your page…" : next.startsWith("/portal/days/") ? "Save and open my scripts" : "Save and open my page"}</button>
      {error && <p className="cx-error" role="alert">{error}</p>}
      <p className="cx-help">Next time, sign in at rothmediaco.com/portal with this email and password.</p>
    </form>
  );
}
