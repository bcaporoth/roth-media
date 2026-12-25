// Per-album design system: curated font pairings, light/dark mood, accent.
// Stored on galleries.design as jsonb: { font, mode, accent }.
// Shared by the Studio Admin panel and the public share page.
//
// The site is the dark "Cinema" look, so an album with nothing saved is
// Cinema: house fonts, dark mood, gold labels. "Light" is still a real
// choice — it sets its own paper palette explicitly (app/theme/share.css,
// .skin-light) instead of inheriting the page colours.

import { normHex, hexToRgb, rgbToHex, contrast } from "./brand-color";

export const DESIGN_FONTS = {
  signature: {
    label: "Signature",
    sub: "Syne · Manrope",
    href: null, // house fonts, already loaded via next/font
    display: null,
    body: null,
  },
  timeless: {
    label: "Timeless",
    sub: "Playfair Display · Source Sans",
    href: "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;0,700;0,800;1,400&family=Source+Sans+3:wght@300;400;600&display=swap",
    display: "'Playfair Display', Georgia, serif",
    body: "'Source Sans 3', 'Helvetica Neue', Arial, sans-serif",
  },
  editorial: {
    label: "Editorial",
    sub: "Cormorant Garamond · Inter",
    href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Inter:wght@300;400;600&display=swap",
    display: "'Cormorant Garamond', Georgia, serif",
    body: "'Inter', 'Helvetica Neue', Arial, sans-serif",
  },
  bold: {
    label: "Bold",
    sub: "Fraunces · Work Sans",
    href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,700;9..144,900&family=Work+Sans:wght@300;400;600&display=swap",
    display: "'Fraunces', Georgia, serif",
    body: "'Work Sans', 'Helvetica Neue', Arial, sans-serif",
  },
};

export const DESIGN_MODES = {
  light: { label: "Light" },
  dark: { label: "Dark" },
};

// main / soft: the swatches the Studio shows and the legacy --clay tokens.
// onDark / onLight: the same hue tuned to stay readable (WCAG AA) as small
// label text on the Cinema dark base and on the light paper skin.
export const DESIGN_ACCENTS = {
  clay: { label: "Clay", main: "#b06a4f", soft: "#cd9075", onDark: "#dcbd7a", onLight: "#8c4c34" },
  sage: { label: "Sage", main: "#71835f", soft: "#96a687", onDark: "#96a687", onLight: "#536443" },
  gold: { label: "Gold", main: "#b08d3f", soft: "#cbb06a", onDark: "#cbb06a", onLight: "#7a601f" },
  wine: { label: "Wine", main: "#8d4a43", soft: "#b0766e", onDark: "#c98f87", onLight: "#7e3d37" },
};

// How the photos are laid out for the client (2026-11-29).
export const DESIGN_LAYOUTS = {
  masonry: { label: "Masonry", sub: "Natural shapes" },
  grid: { label: "Grid", sub: "Neat squares" },
  story: { label: "Story", sub: "One big photo at a time" },
};

// The Look tab's phone preview sends Brandon's unsaved choices in the
// address (?look=…); the share page honours it only for him. Just the look
// parts: covers, folders and names always come from the saved gallery.
const PREVIEW_KEYS = ["font", "mode", "accent", "custom", "accentFrom", "brandLogo", "heroFilm", "layout", "note"];
export function withPreviewLook(saved, raw) {
  let look = null;
  try {
    look = JSON.parse(String(raw || ""));
  } catch {}
  if (!look || typeof look !== "object") return saved;
  const out = { ...(saved && typeof saved === "object" ? saved : {}) };
  for (const k of PREVIEW_KEYS) if (k in look) out[k] = look[k];
  return out;
}

// The welcome note Brandon writes at the top of a gallery. His words only:
// the box starts empty and nothing fills it for him.
export function cleanNote(raw) {
  return String(raw || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f]/g, "")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 600);
}

export function resolveDesign(raw) {
  const d = raw && typeof raw === "object" ? raw : {};
  const custom = normHex(d.custom);
  return {
    font: DESIGN_FONTS[d.font] ? d.font : "signature",
    mode: DESIGN_MODES[d.mode] ? d.mode : "dark",
    accent: d.accent === "custom" && custom ? "custom" : DESIGN_ACCENTS[d.accent] ? d.accent : "clay",
    // 2026-11-28 smart looks: a colour picked from the cover or the client's
    // brand ("custom"), the client's logo on top, a film playing as the header.
    custom: custom || null,
    accentFrom: d.accentFrom === "cover" || d.accentFrom === "brand" ? d.accentFrom : null,
    brandLogo: d.brandLogo === true,
    heroFilm: d.heroFilm ? String(d.heroFilm).slice(0, 200) : null,
    // 2026-11-29: photo layout and the welcome note.
    layout: DESIGN_LAYOUTS[d.layout] ? d.layout : "masonry",
    note: cleanNote(d.note) || null,
    covers: cleanCovers(d.covers),
    folders: cleanFolders(d.folders),
    names: cleanNames(d.names),
    albumDates: cleanAlbumDates(d.albumDates),
    // 2026-12-11 download lock (lib/gallery-lock.js). OFF unless Brandon switches it on
    // for this gallery ("make sure the lock is disabled"): "on" = lock while a bill is open.
    lock: d.lock === "on" ? "on" : null,
    // 2026-12-25 gallery sharing (sharingOn below). ON unless Brandon switches it off.
    sharing: d.sharing === "off" ? "off" : null,
  };
}

// Gallery sharing (the switch on the gallery's Details tab). ON: the client has
// Share buttons for the gallery, each album, folder, photo and film, and those
// links open for anyone. OFF: no Share buttons, and every /g/ link to this
// gallery, old ones too, asks for the sign-in of someone who is on the gallery.
export const sharingOn = (design) => design?.sharing !== "off";

// Each album's shoot date (2026-12-03): { "Album name": "2026-12-03" }.
// Albums sort newest date first (lib/album-order.js).
export function cleanAlbumDates(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw).slice(0, 200)) {
    const day = String(k).trim().slice(0, 140);
    const d = String(v || "");
    if (day && /^\d{4}-\d{2}-\d{2}$/.test(d)) out[day] = d;
  }
  return out;
}

// Names Brandon gives single photos and films (2026-11-28):
// { "IMG_0412.mp4": "Grand Opening Reel" }. The file keeps its real
// filename (storage keys, covers, stats all use it); this is only the name
// people see, on the tile, in the viewer, and on the saved file.
export function cleanName(raw) {
  return String(raw || "").replace(/[\u0000-\u001f]/g, "").trim().replace(/\s+/g, " ").slice(0, 80);
}
// The file name a client's saved copy gets: the name Brandon gave it (kept
// to plain letters so every phone and header accepts it) plus the real
// file's extension; the original filename when there's no usable name.
export function saveNameFor(filename, name) {
  const f = String(filename || "");
  const ext = (f.match(/\.[A-Za-z0-9]{1,5}$/) || [""])[0];
  const base = cleanName(name).replace(/[‘’]/g, "'").replace(/[“”]/g, "").replace(/[^A-Za-z0-9 ._'()&-]/g, "").replace(/\s+/g, " ").trim().slice(0, 70);
  return base ? base + ext : f;
}
export function cleanNames(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw).slice(0, 5000)) {
    const name = cleanName(v);
    if (k && name) out[String(k)] = name;
  }
  return out;
}

// Folders Brandon made inside an album before any photo is in them
// (2026-11-24): { "Album name": ["Reels", "Photos"] }. Studio only; clients
// never see an empty folder. Rides in galleries.design like the covers.
export function cleanFolders(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw).slice(0, 200)) {
    const day = String(k).replace(/›/g, "-").trim().replace(/\s+/g, " ").slice(0, 60);
    if (!day || !Array.isArray(v)) continue;
    const list = [...new Set(v.map((f) => String(f || "").replace(/›/g, "-").trim().replace(/\s+/g, " ").slice(0, 60)).filter(Boolean))].slice(0, 50);
    // An empty list = an album made with "+ Create a new album" that has no
    // folders yet (2026-12-03). It stays until photos go in or it's deleted.
    out[day] = list;
  }
  return out;
}

// Each day album's chosen cover photo (2026-11-09): { "Day name": "file.jpg" }.
// Rides along in galleries.design so no database change was needed. A day
// with no pick (or whose pick was deleted) uses its first photo.
export function cleanCovers(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw).slice(0, 200)) {
    const day = String(k).trim().slice(0, 140);
    const file = String(v || "").replace(/[^\w.\- ]/g, "_").slice(0, 200);
    if (day && file) out[day] = file;
  }
  return out;
}

// ── Colour helpers for the custom accent ──
function mix(a, b, t) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}
function hsl(hex) {
  const [r, g, b] = hexToRgb(hex).map((n) => n / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2, d = max - min;
  return { s: d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), l };
}
// Push a colour toward white (dir > 0) or black until it reads on `bg`.
function readableOn(hex, bg, dir) {
  let c = hex;
  for (let i = 0; i < 24 && contrast(c, bg) < 4.5; i++) c = mix(c, dir > 0 ? "#ffffff" : "#000000", 0.1);
  return c;
}

// Any colour → the same four tones the preset accents carry: readable as
// label text on the dark Cinema base and on the light paper skin.
export function customAccent(hex) {
  const main = normHex(hex) || DESIGN_ACCENTS.clay.main;
  return {
    label: "Custom",
    main,
    soft: mix(main, "#ffffff", 0.3),
    onDark: readableOn(main, "#151311", 1),
    onLight: readableOn(main, "#f4efe6", -1),
  };
}
export const accentOf = (design) => (design.accent === "custom" && design.custom ? customAccent(design.custom) : DESIGN_ACCENTS[design.accent] || DESIGN_ACCENTS.clay);

// From a list of colours (a photo's main colours, or a brand's colours in
// role order), the best accent first: lively, not near-black/white/grey,
// earlier in the list wins a tie.
export function pickAccent(hexes) {
  const list = [...new Set((hexes || []).map(normHex).filter(Boolean))];
  const scored = list
    .map((hex, i) => {
      const { s, l } = hsl(hex);
      const lw = l < 0.14 || l > 0.9 ? 0.1 : l < 0.25 || l > 0.8 ? 0.55 : 1;
      return { hex, score: (s + 0.04) * lw * (1 - Math.min(i, 10) * 0.04) };
    })
    .sort((a, b) => b.score - a.score);
  return { best: scored[0]?.hex || null, choices: scored.slice(0, 5).map((c) => c.hex) };
}

// CSS custom-property overrides for the album wrapper.
//   className  album-skin + skin-cinema (dark, the default) | skin-light
//   style      --font-display/--font-body for a non-house pairing,
//              --skin-accent (label colour, readable in this mood),
//              --clay/--clay-soft for a non-default accent (legacy tokens)
export function designSkin(raw) {
  const design = resolveDesign(raw);
  const font = DESIGN_FONTS[design.font];
  const accent = accentOf(design);
  const light = design.mode === "light";
  const style = {};
  if (font.display) {
    style["--font-display"] = font.display;
    style["--font-body"] = font.body;
  }
  style["--skin-accent"] = light ? accent.onLight : accent.onDark;
  if (design.accent !== "clay") {
    // On the dark base the deep "main" swatch is too dim to read, so the
    // legacy tokens carry the readable tone there.
    style["--clay"] = light ? accent.main : accent.onDark;
    style["--clay-soft"] = light ? accent.soft : accent.onDark;
  }
  return {
    design,
    style,
    fontHref: font.href,
    className: `album-skin ${light ? "skin-light" : "skin-cinema"}`,
  };
}
