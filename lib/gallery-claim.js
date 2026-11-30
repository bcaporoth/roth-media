// Claim link (2026-11-30). Brandon: "I have made galleries not tied to any
// emails… I would like to have a claim button on there, or to be able to send
// something like that."
//
// A client can be on the roster with only a name ("no email yet", a stand-in
// address from lib/no-email.js). Their gallery's normal share link lets
// anyone look and download, but it never ties the gallery to a person. The
// CLAIM link is the same gallery link with a code on the end:
//
//   https://rothmediaco.com/g/<share_token>?claim=<code>
//
// Opened with the right code, the gallery shows a "Make this gallery yours"
// box. The client types their email and it becomes the email on their roster
// row, so the gallery (and their shoots, call sheets and inquiries) are theirs
// when they set up a login.
//
// Why a separate link and not a button on every shared gallery: a wedding
// link gets passed around to guests, and any guest could claim the couple's
// account. Brandon sends the claim link only to the client.
//
// The code is made from the gallery and the stand-in address, so it stops
// working by itself the moment a real email is on the row: one claim, once.
// No database change was needed. Server only (uses the service key as secret).
import crypto from "crypto";
import { isNoEmail } from "./no-email";

const SITE = "https://rothmediaco.com";

export function claimCode(galleryId, ownerEmail) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const email = String(ownerEmail || "").toLowerCase();
  if (!secret || !galleryId || !isNoEmail(email)) return "";
  return crypto.createHmac("sha256", secret).update(`gallery-claim-v1:${galleryId}:${email}`).digest("base64url").slice(0, 16);
}

export function claimMatches(code, galleryId, ownerEmail) {
  const want = claimCode(galleryId, ownerEmail);
  const got = String(code || "");
  if (!want || got.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

export const claimLink = (shareToken, code) => (code ? `${SITE}/g/${shareToken}?claim=${code}` : "");
