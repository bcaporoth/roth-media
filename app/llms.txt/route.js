// /llms.txt — a plain-text description of the business for AI assistants
// and other machine readers (llmstxt.org convention). Facts only, pulled
// from the same modules the site renders from, so a price change here is
// the same price change everywhere. Re-generated hourly.
import { CITIES } from "../../lib/cities";
import { PACKAGES, ADDONS, TRAVEL, money } from "../../lib/packages";
import { EMAIL, PHONE, OWNER_NAME, GOOGLE_PAGE_URL, SOCIAL, CALENDLY } from "../../lib/site";

export const revalidate = 3600;

const SITE = "https://rothmediaco.com";

export function GET() {
  const [photo, film] = PACKAGES.wedding;
  const biz = (id) => PACKAGES.business.find((p) => p.id === id);
  const portrait = PACKAGES.family[0];
  const wAdd = (id) => ADDONS.wedding.find((a) => a.id === id);
  const bAdd = (id) => ADDONS.business.find((a) => a.id === id);
  const towns = CITIES.map((c) => `${c.name}, ${c.state}`).join("; ");

  const lines = [
    "# Roth Media",
    "",
    `> Media for local businesses, based in Waverly, NY, working across the Twin Tiers and the southern Finger Lakes (New York and Pennsylvania): videos and photos shot at the business, to bring more people through the door and make more sales. Also event coverage, real estate photos and video, wedding photography and films, and portraits. Owner-operated by ${OWNER_NAME}. Wedding, portrait, business, event and real estate work is all quoted: send an inquiry at rothmediaco.com/quote.`,
    "",
    "## What we do",
    `- Wedding photography, full day: ${photo.get[0].toLowerCase()}; sneak peek gallery within 48 hours.`,
    `- Wedding videography, full day: two short films (1–3 minutes each), the full ceremony and speeches with clean audio; sneak peek within 48 hours. Full delivery online within twelve weeks.`,
    `- Wedding add-ons: second shooter; guest photos & video messages (QR card on every table); engagement session free with any wedding.`,
    "- Business video and photos (shops, gyms, restaurants, builders, makers) and event coverage — quoted around what each business needs. The client answers three questions (goal, where the content will show up, one-time or monthly) and gets a quote with three options: videos, reels, photos, interviews, team headshots, extra lighting and mics, rush delivery, ads, or a website. They pick one, sign and pay in full on one page. Delivered within two weeks; start at rothmediaco.com/quote?for=business.",
    "- Real estate (agents and brokers): listing photos, listing video and walkthroughs, reels for social, agent headshots and branding. Inquire at rothmediaco.com/quote?for=realestate.",
    `- Portrait session (engagement, senior, family, couples): one hour, one location, 30+ edited photos, sneak peeks within 48 hours.`,
    "",
    "## Where we work",
    `Based in Waverly, NY (Tioga County), at the New York–Pennsylvania line. Towns with their own page: ${towns}. Also Horseheads, Big Flats, Painted Post, Bath, Hammondsport, Watkins Glen, Vestal, Johnson City, Endicott, Wyalusing, Troy, and the rest of the Twin Tiers.`,
    TRAVEL.plain, // no prices on the site (2026-11-29)
    "",
    "## How booking works",
    "- Build a quote online in about two minutes; the exact number is confirmed in writing before the shoot.",
    "- A 50% retainer holds a wedding date; the balance is due 14 days before. One free reschedule with 30 days' notice. If plans change, talking it through is always an option.",
    "- Payments are by card online (Stripe).",
    "- All music is licensed through Epidemic Sound; finished films are cleared for social media, websites, and ads.",
    "- Finished galleries live in a private client account for a year, with unlimited downloads.",
    "",
    "## Contact",
    `- Phone / text: ${PHONE}`,
    `- Email: ${EMAIL}`,
    `- Book a 15-minute call: ${CALENDLY}`,
    `- Google Business Profile (reviews): ${GOOGLE_PAGE_URL}`,
    ...SOCIAL.map((s) => `- ${s.label}: ${s.url}`),
    "",
    "## Key pages",
    `- Home: ${SITE}/`,
    `- Weddings (films, FAQ): ${SITE}/weddings`,
    `- Real estate inquiry: ${SITE}/quote?for=realestate`,
    `- Business — monthly content, ads, events and projects: ${SITE}/#business`,
    `- Send an inquiry: ${SITE}/quote`,
    `- Sitemap: ${SITE}/sitemap.xml`,
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
