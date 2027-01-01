// Studio → Galleries: the ways to line the galleries up (2027-01-01, Brandon:
// "one by name, then by last upload date, and then by date the gallery was
// made"). Each one starts in its most useful direction; picking it again
// flips it.

const time = (iso) => (iso ? new Date(iso).getTime() || 0 : 0);
const byName = (a, b) => (a.title || "").localeCompare(b.title || "", "en", { sensitivity: "base", numeric: true });

export const SORTS = [
  { id: "name", label: "Name", ways: ["A to Z", "Z to A"], compare: byName },
  { id: "upload", label: "Last upload", ways: ["newest first", "oldest first"], compare: (a, b) => time(b.lastUploadAt) - time(a.lastUploadAt), missing: (g) => !g.lastUploadAt },
  { id: "made", label: "Date made", ways: ["newest first", "oldest first"], compare: (a, b) => time(b.created_at) - time(a.created_at) },
  { id: "files", label: "Most files", ways: ["most first", "fewest first"], compare: (a, b) => (b.media_count || 0) - (a.media_count || 0) },
];

export const DEFAULT_SORT = { id: "made", flip: false };

// Whatever was saved on this device, or the default if it makes no sense.
export function cleanSort(raw) {
  return SORTS.some((s) => s.id === raw?.id) ? { id: raw.id, flip: raw.flip === true } : DEFAULT_SORT;
}

// Ties fall back to the name. A gallery with nothing uploaded yet has no
// upload date, so it stays last both ways round.
export function sortGalleries(list, { id, flip }) {
  const s = SORTS.find((x) => x.id === id) || SORTS.find((x) => x.id === DEFAULT_SORT.id);
  const gone = s.missing || (() => false);
  return [...list].sort((a, b) => gone(a) - gone(b) || (flip ? -1 : 1) * s.compare(a, b) || byName(a, b));
}

// The newest upload: the last file added, or a new version of a film swapped
// into an old one's place (that keeps its row, so design.review holds the time).
export function lastUpload(newestFileAt, review) {
  const all = [newestFileAt, ...Object.values(review || {}).map((r) => r?.at)].filter((d) => time(d));
  return all.sort((a, b) => time(b) - time(a))[0] || null;
}
