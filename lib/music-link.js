// The client's Epidemic Sound invite link (2026-12-08, Brandon: "put this
// link as a button somewhere on our clients' page ... extremely simple for
// them"). Brandon is on Epidemic Sound Pro: a client's post of his video only
// stops getting flagged once that post's link is on his Safelist. Epidemic
// makes one invite link per client (Settings → Safelist → Invites); the
// client opens it and pastes their post link, no Epidemic sign-in.
//
// Stored in clients.inspo.music (no new column). Brandon pastes it on the
// client's page in Studio → Settings; the client's portal home then shows a
// "Clear my video" button. Only a real Epidemic invite link is ever saved or
// shown, so the button can never point anywhere else.
export const MUSIC_LINK_RE = /^https:\/\/www\.epidemicsound\.com\/client-clearing\/[0-9a-f-]{36}\/?$/i;

export function cleanMusicLink(v) {
  const s = String(v || "").trim();
  return MUSIC_LINK_RE.test(s) ? s : "";
}
