// The Roth Media logo (2026-11-30), from Brandon's brand pack (RothSandisk ›
// 04 Roth_Media_Brand_Assets): the brushed R with the orange play mark
// (03_Standalone_R) is the mark, and the bracketed ROTH MEDIA
// (02_Primary_Wordmark) is the words. Together they are the logo in every
// menu and footer. Web-size copies live in public/brand. Two tones ride along
// and CSS picks one: white on the dark site, black inside a light gallery
// skin or with tone="light". The pack is PNG only (no SVG), so both are images.
// Size: `height` is the R's height (30px on phones, 36px from tablet up by
// default); the words are set a little shorter beside it.
const WORD = { w: 645, h: 144 };

// Just the words (the bracketed ROTH MEDIA), for spots that place the R themselves.
export function BrandWord({ height = null, tone = "auto", className = "" }) {
  return (
    <span className={`brand-word brand-logo--${tone} ${className}`.trim()} role="img" aria-label="Roth Media" style={height ? { "--word-h": typeof height === "number" ? `${height}px` : height } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-logo-dark" src="/brand/wordmark-on-dark.png" alt="" width={WORD.w} height={WORD.h} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-logo-light" src="/brand/wordmark-on-light.png" alt="" width={WORD.w} height={WORD.h} loading="lazy" />
    </span>
  );
}

export default function BrandLogo({ height = null, tone = "auto", className = "" }) {
  return (
    <span className={`brand-logo brand-logo--${tone} ${className}`.trim()} role="img" aria-label="Roth Media" style={height ? { "--logo-h": typeof height === "number" ? `${height}px` : height } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-logo-r brand-logo-dark" src="/brand/r-on-dark.png" alt="" width="426" height="320" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-logo-r brand-logo-light" src="/brand/r-on-light.png" alt="" width="426" height="320" loading="lazy" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-logo-w brand-logo-dark" src="/brand/wordmark-on-dark.png" alt="" width={WORD.w} height={WORD.h} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-logo-w brand-logo-light" src="/brand/wordmark-on-light.png" alt="" width={WORD.w} height={WORD.h} loading="lazy" />
    </span>
  );
}
