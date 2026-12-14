// The client's website (2026-12-14, Brandon: "a place where I can drop their
// link, and get a place for them on their end to click on the link to see
// it"). Brandon builds client sites in The Local Spot, his landing-page
// builder, then pastes the site's address on the client's page in Studio.
// The client's portal home then shows a "View your website" button.
//
// Stored in clients.inspo.website (no new column, same as the music link in
// lib/music-link.js). Any http(s) address is allowed, so a site that later
// moves to the client's own domain still works. A bare "joesbakery.com" gets
// https:// put in front. Anything that is not a web address is refused, so
// the button can never run script or open a file.
export function cleanWebsiteLink(v) {
  let s = String(v || "").trim();
  if (!s) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s.replace(/^\/+/, "")}`;
  let u;
  try { u = new URL(s); } catch { return ""; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "";
  if (!u.hostname.includes(".") || u.username || u.password) return "";
  return u.href.slice(0, 500);
}

// What the button and the studio show: the address without https:// and
// without a trailing slash ("joesbakery.thelocalspot.com").
export function websiteLabel(href) {
  return String(href || "").replace(/^https?:\/\//i, "").replace(/\/$/, "");
}
