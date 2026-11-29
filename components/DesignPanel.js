"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  DESIGN_FONTS,
  DESIGN_MODES,
  DESIGN_ACCENTS,
  DESIGN_LAYOUTS,
  resolveDesign,
  accentOf,
} from "../lib/design";

// Studio Admin — per-gallery design: font pairing, light/dark mood, accent.
// Live preview updates as you click; Save writes galleries.design.

async function api(payload) {
  const res = await fetch("/api/admin/gallery", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

const PREVIEW = {
  light: { bg: "#f4efe6", ink: "#221f1a", soft: "#6b6358" },
  dark: { bg: "#191612", ink: "#f1ebdf", soft: "#b4a894" },
};

export default function DesignPanel({ galleryId, design: initial, shareToken, title }) {
  const [open, setOpen] = useState(false);
  const [design, setDesign] = useState(() => resolveDesign(initial));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  // Quick looks (2026-11-28): cover colours, the client's brand, films.
  const [ideas, setIdeas] = useState(null);
  // 2026-11-29: Brandon's default look (undefined = not loaded yet) and the
  // phone preview.
  const [defaultLook, setDefaultLook] = useState(undefined);
  const [defMsg, setDefMsg] = useState("");
  const [phone, setPhone] = useState(null); // preview URL while open

  useEffect(() => {
    if (!open || defaultLook !== undefined) return;
    api({ action: "get-default-look" })
      .then((j) => setDefaultLook(j.look || null))
      .catch(() => setDefaultLook(null));
  }, [open, defaultLook]);

  useEffect(() => {
    if (!phone) return;
    const onKey = (e) => e.key === "Escape" && setPhone(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phone]);

  useEffect(() => {
    if (!open || ideas) return;
    api({ action: "design-ideas", galleryId })
      .then(setIdeas)
      .catch(() => setIdeas({ cover: null, brand: null, films: [] }));
  }, [open, ideas, galleryId]);

  // Load the three Google pairings so the pickers + preview render true.
  useEffect(() => {
    if (!open) return;
    Object.values(DESIGN_FONTS).forEach((f) => {
      if (f.href && !document.querySelector(`link[href="${f.href}"]`)) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = f.href;
        document.head.appendChild(link);
      }
    });
  }, [open]);

  function set(part) {
    setDesign((d) => ({ ...d, ...part }));
    setMsg("");
  }

  async function saveDefault() {
    setDefMsg("");
    try {
      const j = await api({ action: "set-default-look", design });
      setDefaultLook(j.look);
      setDefMsg("Saved ✓ New galleries will start with this look.");
    } catch (e) {
      setDefMsg(e.message);
    }
  }
  const lookOf = (d) => `${d.font}|${d.mode}|${d.accent}|${d.layout}`;
  const isDefault = defaultLook && lookOf(defaultLook) === lookOf(design);

  function openPhone() {
    const { font, mode, accent, custom, accentFrom, brandLogo, heroFilm, layout, note } = design;
    const look = JSON.stringify({ font, mode, accent, custom, accentFrom, brandLogo, heroFilm, layout, note });
    setPhone(`/g/${shareToken}?look=${encodeURIComponent(look)}`);
  }

  async function save() {
    setBusy(true);
    setMsg("");
    try {
      await api({ action: "set-design", galleryId, design });
      setMsg("Design saved ✓ — it's live on the gallery now.");
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  const font = DESIGN_FONTS[design.font];
  const accent = accentOf(design);
  const cover = ideas?.cover;
  const brand = ideas?.brand;
  const films = ideas?.films || [];
  const useColor = (hex, from) => set({ accent: "custom", custom: hex, accentFrom: from });
  const swatches = (list, from) => (
    <div className="design-accents design-swatches">
      {list.map((hex) => (
        <button
          key={hex}
          type="button"
          title={hex}
          aria-label={`Use the color ${hex}`}
          className={"design-accent" + (design.accent === "custom" && design.custom === hex ? " is-on" : "")}
          style={{ background: hex }}
          onClick={() => useColor(hex, from)}
        />
      ))}
    </div>
  );
  const pv = PREVIEW[design.mode];
  const pvDisplay = font.display || "var(--font-display), 'Syne', sans-serif";
  const pvBody = font.body || "var(--font-body), 'Manrope', sans-serif";

  return (
    <div className="design">
      <button type="button" className="cover-picker-toggle" onClick={() => setOpen(!open)}>
        {open ? "Close" : "Design"}
      </button>
      {open && (
        <div className="design-panel">
          <div
            className="design-preview"
            style={{ background: pv.bg, color: pv.ink }}
          >
            {design.brandLogo && brand?.logoUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img className="design-preview-logo gal-brandlogo" src={brand.logoUrl} alt="" />
            )}
            <span
              className="design-preview-kick"
              style={{ color: accent.main, fontFamily: pvBody }}
            >
              {design.mode === "dark" ? "An evening premiere" : "A Roth Media gallery"}
            </span>
            <strong style={{ fontFamily: pvDisplay }}>
              {title || "Nolan & Kennedy"}
            </strong>
            <span style={{ color: pv.soft, fontFamily: pvBody }}>
              Watch, view, and download — filmed by Roth Media.
            </span>
            <span
              className="design-preview-btn"
              style={{ background: accent.main, fontFamily: pvBody }}
            >
              View gallery ↓
            </span>
          </div>

          <div className="design-group design-quick">
            <strong>Quick looks</strong>
            {!ideas ? (
              <p className="cover-picker-hint">Looking at this gallery…</p>
            ) : (
              <>
                <div className="design-quick-row">
                  <button
                    type="button"
                    className={"design-quick-btn" + (design.accentFrom === "cover" && design.accent === "custom" ? " is-on" : "")}
                    disabled={!cover}
                    onClick={() => cover && useColor(cover.best, "cover")}
                  >
                    <span aria-hidden="true">🎨</span> Match the cover
                    <small>{cover ? "Takes the color from the cover photo" : "Needs a photo as the cover"}</small>
                  </button>
                  <button
                    type="button"
                    className={"design-quick-btn" + (design.accentFrom === "brand" && design.accent === "custom" ? " is-on" : "")}
                    disabled={!brand}
                    onClick={() => brand && set({ ...(brand.best ? { accent: "custom", custom: brand.best, accentFrom: "brand" } : {}), brandLogo: Boolean(brand.logoUrl) })}
                  >
                    <span aria-hidden="true">🏷</span> Use their brand
                    <small>{brand ? `${brand.name || "Their"} colors${brand.logoUrl ? " + logo" : ""}` : "No brand colors or logo saved for this client yet"}</small>
                  </button>
                </div>
                {design.accentFrom === "cover" && cover && (
                  <div className="design-sub"><span>More colors from the cover</span>{swatches(cover.choices, "cover")}</div>
                )}
                {design.accentFrom === "brand" && brand && (
                  <div className="design-sub">
                    {brand.choices.length > 0 && (<><span>Their colors</span>{swatches(brand.choices, "brand")}</>)}
                    {brand.logoUrl && (
                      <label className="design-check">
                        <input type="checkbox" checked={design.brandLogo} onChange={(e) => set({ brandLogo: e.target.checked })} />
                        Show their logo at the top
                      </label>
                    )}
                  </div>
                )}

                <div className="design-film">
                  <span className="design-film-q"><span aria-hidden="true">🎬</span> What plays at the top?</span>
                  {films.length === 0 ? (
                    <p className="cover-picker-hint">The cover photo. (Add a film to this gallery to play one there instead.)</p>
                  ) : (
                    <div className="design-film-row">
                      <button type="button" className={"design-film-btn" + (!design.heroFilm ? " is-on" : "")} onClick={() => set({ heroFilm: null })}>
                        <span className="design-film-thumb is-photo" aria-hidden="true">🖼</span>
                        <span>Cover photo</span>
                      </button>
                      {films.map((f) => (
                        <button key={f.filename} type="button" className={"design-film-btn" + (design.heroFilm === f.filename ? " is-on" : "")} onClick={() => set({ heroFilm: f.filename })}>
                          <span className="design-film-thumb" aria-hidden="true" style={f.thumbUrl ? { backgroundImage: `url(${f.thumbUrl})` } : undefined}>▶</span>
                          <span>{f.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {design.heroFilm && <p className="cover-picker-hint">A few silent seconds of it loop behind the title. Clients can still watch the whole film below.</p>}
                </div>
              </>
            )}
          </div>

          <div className="design-group">
            <strong>Fonts</strong>
            <div className="design-fonts">
              {Object.entries(DESIGN_FONTS).map(([key, f]) => (
                <button
                  key={key}
                  type="button"
                  className={"design-font" + (design.font === key ? " is-on" : "")}
                  onClick={() => set({ font: key })}
                >
                  <span
                    className="design-font-sample"
                    style={{
                      fontFamily: f.display || "var(--font-display), 'Syne', sans-serif",
                    }}
                  >
                    Aa
                  </span>
                  <span className="design-font-meta">
                    <em>{f.label}</em>
                    <small>{f.sub}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="design-row">
            <div className="design-group">
              <strong>Mood</strong>
              <div className="design-modes">
                {Object.entries(DESIGN_MODES).map(([key, m]) => (
                  <button
                    key={key}
                    type="button"
                    className={"design-mode" + (design.mode === key ? " is-on" : "")}
                    onClick={() => set({ mode: key })}
                  >
                    <span
                      className="design-mode-chip"
                      style={{ background: PREVIEW[key].bg, borderColor: PREVIEW[key].soft }}
                    />
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="design-group">
              <strong>Accent</strong>
              <div className="design-accents">
                {Object.entries(DESIGN_ACCENTS).map(([key, a]) => (
                  <button
                    key={key}
                    type="button"
                    title={a.label}
                    aria-label={`Accent: ${a.label}`}
                    className={"design-accent" + (design.accent === key ? " is-on" : "")}
                    style={{ background: a.main }}
                    onClick={() => set({ accent: key, accentFrom: null })}
                  />
                ))}
                {design.custom && (
                  <button
                    type="button"
                    title={design.accentFrom === "brand" ? "Their brand color" : "Color from the cover"}
                    aria-label="Accent: the picked color"
                    className={"design-accent" + (design.accent === "custom" ? " is-on" : "")}
                    style={{ background: design.custom }}
                    onClick={() => set({ accent: "custom" })}
                  />
                )}
              </div>
            </div>
          </div>

          <div className="design-group">
            <strong>Layout</strong>
            <div className="design-layouts">
              {Object.entries(DESIGN_LAYOUTS).map(([key, l]) => (
                <button
                  key={key}
                  type="button"
                  className={"design-layout" + (design.layout === key ? " is-on" : "")}
                  onClick={() => set({ layout: key })}
                  aria-pressed={design.layout === key}
                >
                  <span className={`design-layout-pic is-${key}`} aria-hidden="true">
                    <i /><i /><i /><i /><i /><i />
                  </span>
                  <span className="design-font-meta">
                    <em>{l.label}</em>
                    <small>{l.sub}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="design-group">
            <label className="design-note-label" htmlFor={`design-note-${galleryId}`}>
              <strong>Welcome note</strong>
              <small>Optional. Shows near the top of the gallery, in your words.</small>
            </label>
            <textarea
              id={`design-note-${galleryId}`}
              className="design-note"
              rows={4}
              maxLength={600}
              value={design.note || ""}
              onChange={(e) => set({ note: e.target.value })}
            />
            <small className="design-note-count">{(design.note || "").length}/600 · leave it empty for no note</small>
          </div>

          <div className="design-actions">
            <button type="button" onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save design"}
            </button>
            {shareToken && (
              <button type="button" className="design-phone-btn" onClick={openPhone}>
                <span aria-hidden="true">📱</span> Phone preview
              </button>
            )}
            {shareToken && (
              <a href={`/g/${shareToken}`} target="_blank" rel="noreferrer">
                Open gallery ↗
              </a>
            )}
          </div>
          {msg && <p className="cover-picker-hint" role="status">{msg}</p>}

          <div className="design-default">
            <div className="design-default-copy">
              <strong>Your default look</strong>
              <small>
                {defaultLook === undefined
                  ? "Checking…"
                  : defaultLook
                    ? `New galleries start with: ${DESIGN_FONTS[defaultLook.font].label} fonts · ${DESIGN_MODES[defaultLook.mode].label} · ${DESIGN_ACCENTS[defaultLook.accent].label} · ${DESIGN_LAYOUTS[defaultLook.layout].label}`
                    : "Not set yet. New galleries start with the house look."}
              </small>
            </div>
            <div className="design-default-btns">
              <button type="button" onClick={saveDefault} disabled={defaultLook === undefined || Boolean(isDefault)}>
                {isDefault ? "This is your default ✓" : "Save as my default look"}
              </button>
              {defaultLook && !isDefault && (
                <button type="button" onClick={() => set({ ...defaultLook, accentFrom: null })}>
                  Use my default here
                </button>
              )}
            </div>
            <small className="design-default-hint">Fonts, mood, color and layout. A color from a cover or a client&apos;s brand, the film, the logo and the note stay with this gallery only.</small>
            {defMsg && <p className="cover-picker-hint" role="status">{defMsg}</p>}
          </div>
        </div>
      )}
      {phone && createPortal(
        <div className="design-phone" role="dialog" aria-modal="true" aria-label="Phone preview" onClick={(e) => e.target === e.currentTarget && setPhone(null)}>
          <div className="design-phone-box">
            <div className="design-phone-top">
              <span>On a phone, with your choices (even before you save)</span>
              <button type="button" onClick={() => setPhone(null)} aria-label="Close the phone preview">Close ✕</button>
            </div>
            <div className="design-phone-frame">
              <iframe src={phone} title="Gallery on a phone" />
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
