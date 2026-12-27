"use client";

// /card/profile: name, email, phone, business, one button. Their details go
// on file with Brandon (a client record). The page is open to anyone, so it
// never signs anybody in by itself: the sign-in code goes to the email.

import FocusHere from "./FocusHere";
import { useState } from "react";
import SaveCardButton from "./SaveCardButton";
import { track } from "../lib/track";

export default function CardProfileForm() {
  const [status, setStatus] = useState("idle"); // idle | going | sent | signin | error
  const [err, setErr] = useState("");
  const [email, setEmail] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget).entries());
    setStatus("going"); setErr(""); setEmail(String(d.email || "").trim());
    try {
      const res = await fetch("/api/card/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "That didn't work. Try again.");
      track("card_profile_made");
      setStatus(j.sent ? "sent" : "signin");
    } catch (e2) { setStatus("error"); setErr(e2.message); }
  }

  if (status === "sent" || status === "signin") {
    return (
      <div className="mx-done" role="status"><FocusHere />
        <p className="mx-done-title">{status === "sent" ? "Check your email." : "Brandon has your details."}</p>
        {status === "sent"
          ? <p>Brandon has your details. A sign-in code is on its way to {email}. Type the code on the sign-in page and you&apos;re in.</p>
          : <p>Sign in with {email} any time to see your page.</p>}
        <div className="mx-done-acts"><a className="cx-btn cx-btn--light cx-btn--lg" href={`/portal?email=${encodeURIComponent(email)}`}>Open the sign-in page</a></div>
        <SaveCardButton where="card-profile" />
      </div>
    );
  }

  return (
    <form className="wk-form" onSubmit={onSubmit}>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="cform-honey" aria-hidden="true" />
      <label className="mx-field"><span className="cx-label">Your name *</span><input className="cx-input" name="name" required autoComplete="name" /></label>
      <label className="mx-field"><span className="cx-label">Email * <small>this is how you sign in</small></span><input className="cx-input" name="email" type="email" required autoComplete="email" inputMode="email" /></label>
      <label className="mx-field"><span className="cx-label">Phone <small>optional</small></span><input className="cx-input" name="phone" type="tel" autoComplete="tel" /></label>
      <label className="mx-field"><span className="cx-label">Your business <small>if you have one</small></span><input className="cx-input" name="business" autoComplete="organization" /></label>
      {status === "error" && <p className="cx-error" role="alert">{err}</p>}
      <button type="submit" className="cx-btn cx-btn--light cx-btn--xl cx-btn--block" disabled={status === "going"}>{status === "going" ? "Creating your profile…" : "Create my profile"}</button>
      <p className="cx-help">Tapping the button gives Brandon your details and makes your free Roth Media account. A sign-in code goes to your email. <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy</a></p>
    </form>
  );
}
