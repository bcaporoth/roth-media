// Minimal Resend client — plain fetch, no SDK. Used for premiere emails.
// Requires RESEND_API_KEY in the environment (Vercel → Settings → Env Vars).

import { isNoEmail } from "./no-email";

const RESEND_API_KEY = process.env.RESEND_API_KEY || "";

export const resendConfigured = Boolean(RESEND_API_KEY);

export const FROM = 'Brandon Roth <brandon@rothventures.co>';

// scheduledAt: ISO 8601 string → Resend delivers the email at that moment.
// Up to 100 messages in one request (broadcasts). Each: { to, subject, html, text }.
export async function sendBatch(messages) {
  if (!resendConfigured) throw new Error("Resend not configured");
  messages = messages.filter((m) => !isNoEmail(m.to)); // clients added without an email
  if (!messages.length) return { data: [] };
  const res = await fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(messages.map((m) => ({
      from: FROM, to: [m.to], subject: m.subject,
      ...(m.html ? { html: m.html } : {}), ...(m.text ? { text: m.text } : {}),
      // Gmail/Apple show a native "Unsubscribe" button when this header is present.
      ...(m.unsubscribe ? { headers: { "List-Unsubscribe": `<${m.unsubscribe.replace("/unsubscribe?", "/api/unsubscribe?")}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
    }))),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message || `Resend error ${res.status}`);
  return json;
}

// cc: extra addresses that get a copy (Brandon CCs himself on "it's ready").
// attachments: [{ filename, content }] with content in base64. idempotencyKey:
// Resend sends one email per key, however many times it is asked (24 hours).
export async function sendEmail({ to, subject, html, text, scheduledAt = null, cc = [], attachments = [], idempotencyKey = "" }) {
  if (!resendConfigured) throw new Error("Resend not configured");
  if (isNoEmail(to)) throw new Error("This client has no email yet — add one first.");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      ...(cc.length ? { cc } : {}),
      subject,
      ...(html ? { html } : {}),
      ...(text ? { text } : {}),
      ...(attachments.length ? { attachments } : {}),
      ...(scheduledAt ? { scheduled_at: scheduledAt } : {}),
    }),
  });
  const json = await res.json().catch(() => ({}));
  // 409 on a key means that email was already sent, or is going out right now.
  if (idempotencyKey && res.status === 409) return { id: "", duplicate: true };
  if (!res.ok) throw new Error(json?.message || `Resend error ${res.status}`);
  return json; // { id }
}
