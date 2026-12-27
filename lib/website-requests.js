// "Request a change" on a client's website (2026-12-25, Brandon asked where in
// the client journey they learn how to get their site edited; "it must be put
// in the more intuitive spot"). The agreement already says changes go through
// him; this is the button for it, on the same card as "View your website".
//
// Each request is one site_events row named "website_request" (no new table,
// the same way music requests work in lib/music-server.js), ticked off with
// data.done_at. The public stats beacon (/api/t) can write any event name but
// refuses /portal paths, so reading only /portal/website/<client id> rows
// means nobody can slip a made-up request onto Today.
import { isNoEmail } from "./no-email";

export const WEBSITE_REQUEST = "website_request";
export const REQUEST_MAX = 2000;
const ROOT = "/portal/website/";
const DONE_DAYS = 30; // how long a finished one stays on the client's card
export const requestPath = (clientId) => `${ROOT}${clientId}`;

const dayWord = (iso) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

// What the client's card lists: everything still open, and what was finished
// in the last 30 days. Newest first.
export async function requestsFor(db, clientId, now = new Date()) {
  const { data, error } = await db.from("site_events").select("id, created_at, data").eq("name", WEBSITE_REQUEST).eq("path", requestPath(clientId)).order("created_at", { ascending: false }).limit(60);
  if (error) return [];
  const since = now.getTime() - DONE_DAYS * 86400000;
  return (data || [])
    .filter((r) => r.data?.text && (!r.data.done_at || new Date(r.data.done_at).getTime() > since))
    .map((r) => requestView(r));
}

export const requestView = (r) => ({ id: r.id, text: r.data.text, sent: dayWord(r.created_at), done: r.data.done_at ? dayWord(r.data.done_at) : "" });

// Today → "Website changes": every open request, the longest wait first.
export async function openRequests(db) {
  const { data, error } = await db.from("site_events").select("id, created_at, path, data").eq("name", WEBSITE_REQUEST).like("path", `${ROOT}%`).is("data->>done_at", null).order("created_at", { ascending: true }).limit(200);
  if (error) return [];
  const open = (data || []).filter((r) => r.data?.text).map((r) => ({ r, clientId: r.path.slice(ROOT.length) }));
  const ids = [...new Set(open.map((x) => x.clientId))];
  if (!ids.length) return [];
  const { data: clients } = await db.from("clients").select("id, name, email, website:inspo->>website").in("id", ids);
  const byId = new Map((clients || []).map((c) => [c.id, c]));
  // A client who was removed takes their requests off the list with them.
  return open.filter((x) => byId.has(x.clientId)).map(({ r, clientId }) => {
    const c = byId.get(clientId);
    return { id: r.id, clientId, name: String(c.name || "").trim() || (isNoEmail(c.email) ? "A client" : c.email), website: c.website || "", text: r.data.text, sent: dayWord(r.created_at) };
  });
}
