// "Send them their page" (2026-12-04). Brandon: "from the client's page there
// can be a button for me to send them to their page. If they don't have an
// account, create the proper path that then lands them onto their page but
// easily set up email and password."
//
// Two kinds of link, picked by whether they can already sign in:
//   signin : /portal?email=…            they have a password; sign in, done
//   invite : /portal/start/<id>.<code>  ONE screen: their email is shown,
//            they choose a password, and they land on their page. No emailed
//            code to type.
// The invite code lives on their login (app_metadata.invite) as a hash, never
// the code itself. It works for 14 days and until they have used it once.
// Tapping the button again makes a new link; the last three still work, so a
// link he already texted is not cancelled by a second tap.
// Opening the link changes nothing (a link preview can not use it up): only
// saving a password does.

import { createHash, randomBytes } from "node:crypto";
import { findAuthUser, canSignIn } from "./auth-users";

const SITE = "https://rothmediaco.com";
export const INVITE_DAYS = 14;
const KEEP = 3;
const hashOf = (code) => createHash("sha256").update(String(code)).digest("hex");
const fresh = (at) => Date.now() - (Date.parse(at || "") || 0) < INVITE_DAYS * 86400000;
const first = (name) => String(name || "").trim().split(/\s+/)[0] || "";

// The words Brandon sends (text or email). Plain facts, same opening as his
// other texts from the Command Center.
export function inviteWords({ name, email, url, kind }) {
  const hi = `Hi${first(name) ? ` ${first(name)}` : ""}, it's Brandon.`;
  const what = "Here is your Roth Media page. Your galleries, forms and payments are all in one place.";
  const how = kind === "invite"
    ? "Tap the link and choose a password:"
    : `Sign in with your email (${email}) and your password:`;
  return `${hi} ${what} ${how} ${url}`;
}

// Only portal pages may be a landing place (same rule as the sign-in page).
export const safeNext = (v) => (/^\/portal(\/[\w-]+)*\/?$/.test(String(v || "")) ? String(v) : "");

// → { kind, url }. Makes the login if there is none (already confirmed).
// `next` (a portal page, e.g. /portal/days/<id>) is where they land after
// signing in or choosing a password, instead of their home (2026-12-05,
// Brandon: "a link that takes them to their script page").
export async function portalLink(db, email, next = "") {
  const to = safeNext(next);
  let user = await findAuthUser(db, email);
  if (user && canSignIn(user)) return { kind: "signin", url: `${SITE}/portal?email=${encodeURIComponent(email)}${to ? `&next=${encodeURIComponent(to)}` : ""}` };
  if (!user) {
    const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true });
    // Two taps at once: the other one made the login a moment ago. Use it.
    user = data?.user || (error ? await findAuthUser(db, email) : null);
    if (!user) throw new Error((error?.message && error.message !== "{}" ? error.message : "") || "Could not make their login. Try again.");
  }
  const code = randomBytes(18).toString("base64url");
  const old = (user.app_metadata?.invite?.codes || []).filter((c) => fresh(c.at)).slice(0, KEEP - 1);
  const { error } = await db.auth.admin.updateUserById(user.id, {
    app_metadata: { ...(user.app_metadata || {}), invite: { codes: [{ h: hashOf(code), at: new Date().toISOString() }, ...old] } },
  });
  if (error) throw new Error(error.message);
  return { kind: "invite", url: `${SITE}/portal/start/${user.id}.${code}${to ? `?next=${encodeURIComponent(to)}` : ""}` };
}

// key = "<user id>.<code>" → { user } when the link is good, else { why }.
//   why: "bad" (not a real link) · "used" (they already chose a password) · "old" (ran out)
export async function readInvite(db, key) {
  const m = /^([0-9a-f-]{36})\.([\w-]{16,64})$/i.exec(String(key || ""));
  if (!m) return { why: "bad" };
  const { data, error } = await db.auth.admin.getUserById(m[1]);
  const user = data?.user;
  if (error || !user) return { why: "bad" };
  const codes = user.app_metadata?.invite?.codes || [];
  const hit = codes.find((c) => c.h === hashOf(m[2]));
  if (!hit) return { why: canSignIn(user) ? "used" : "bad" };
  if (!fresh(hit.at)) return { why: "old" };
  return { user };
}

// Save the password they chose and close the invite. → { email } or { why }.
export async function useInvite(db, key, password) {
  const r = await readInvite(db, key);
  if (!r.user) return r;
  const { error } = await db.auth.admin.updateUserById(r.user.id, {
    password,
    email_confirm: true,
    user_metadata: { ...(r.user.user_metadata || {}), password_set: true },
    app_metadata: { ...(r.user.app_metadata || {}), invite: { usedAt: new Date().toISOString() } },
  });
  if (error) throw new Error(error.message);
  return { email: r.user.email };
}
