// Walk-ins (2026-11-17). Brandon walks into a local business, shoots a short
// video, and shows a QR from Studio → More → Walk-in. The owner scans it,
// taps "Claim my free gallery" on /walkin, and lands signed in on their portal
// home with a gallery waiting. (The $100 gift cards ended 2026-12-22.)
//
// No table change. One `submissions` row per walk-in:
//   kind "walkin", utm = { type: "business", business, galleryId }
// Server only.

import crypto from "node:crypto";

export const WALKIN_PATH = "/walkin";

const lower = (s) => String(s || "").trim().toLowerCase();

// The key in the QR link. Not a login — it only keeps the sign-up page from
// being used by anyone who hasn't been handed the QR by Brandon.
export function walkinKey() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!secret) return "";
  return crypto.createHmac("sha256", secret).update("walkin-v1").digest("base64url").slice(0, 10);
}
export const walkinKeyOk = (k) => {
  const want = walkinKey();
  return Boolean(want) && String(k || "") === want;
};
export const walkinUrl = (site = "https://rothmediaco.com") => `${site}${WALKIN_PATH}?k=${walkinKey()}`;

export async function loadWalkin(db, email) {
  try {
    const { data } = await db.from("submissions").select("id, created_at, name, utm").eq("kind", "walkin").eq("email", lower(email)).order("created_at", { ascending: false }).limit(1).maybeSingle();
    return data || null;
  } catch {
    return null;
  }
}
