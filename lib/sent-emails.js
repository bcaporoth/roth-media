// Studio → Clients → Emails sent (2026-12-13). Every email the site has sent,
// read straight from Resend's own log (GET /emails), so nothing has to be
// saved on our side and older sends show up too. The body of one email is a
// second call (GET /emails/{id}) made only when Brandon opens it.
//
// The key: RESEND_READ_KEY if set, otherwise RESEND_API_KEY. A Resend key made
// with "Sending access" only can send but can't read the log; then make a
// "Full access" key in Resend and put it in RESEND_READ_KEY on Vercel.

import { EMAIL } from "./site";
import { FROM } from "./resend";
import { LEAD_ALERT_TO, LEAD_SMS_TO } from "./studio-emails";

const KEY = process.env.RESEND_READ_KEY || process.env.RESEND_API_KEY || "";
export const sentLogConfigured = Boolean(KEY);

// The one address clients should ever see mail from (project rule, 2026-12-13).
export const CLIENT_FROM = "brandon@rothventures.co";
export const SITE_FROM = FROM;

// Mail that goes to Brandon himself (lead alerts, the morning email, texts to
// his phone) — kept out of the "To clients" view.
export const OWN_ADDRESSES = [EMAIL, LEAD_ALERT_TO, LEAD_SMS_TO, "b.caporoth@gmail.com"]
  .filter(Boolean)
  .map((a) => a.toLowerCase());

export function addressOf(s) {
  const m = String(s || "").match(/<([^>]+)>/);
  return (m ? m[1] : String(s || "")).trim().toLowerCase();
}

async function resend(path) {
  if (!KEY) throw new Error("Email isn't set up (RESEND_API_KEY)");
  const res = await fetch(`https://api.resend.com${path}`, {
    headers: { Authorization: `Bearer ${KEY}` },
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403)
    throw new Error("The Resend key can send but can't read the sent log. Make a Full access key in Resend and add it on Vercel as RESEND_READ_KEY.");
  if (!res.ok) throw new Error(json?.message || `Resend error ${res.status}`);
  return json;
}

const slim = (e) => ({
  id: e.id,
  from: e.from || "",
  to: Array.isArray(e.to) ? e.to : e.to ? [e.to] : [],
  cc: Array.isArray(e.cc) ? e.cc : e.cc ? [e.cc] : [],
  subject: e.subject || "",
  createdAt: e.created_at || null,
  scheduledAt: e.scheduled_at || null,
  status: e.last_event || "",
});

// One page of the log, newest first. after = the last id of the page before.
export async function listSent({ after = null, limit = 100 } = {}) {
  const q = new URLSearchParams({ limit: String(Math.min(100, Math.max(1, limit))) });
  if (after) q.set("after", after);
  const json = await resend(`/emails?${q}`);
  return { emails: (json.data || []).map(slim), hasMore: Boolean(json.has_more) };
}

// One email with its body.
export async function getSent(id) {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(String(id || ""))) throw new Error("Bad email id");
  const e = await resend(`/emails/${id}`);
  return { ...slim(e), html: e.html || "", text: e.text || "", replyTo: e.reply_to || null };
}
