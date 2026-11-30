// The Roth Media logo (2026-11-30), from Brandon's brand pack (RothSandisk ›
// 04 Roth_Media_Brand_Assets). Two marks: the brushed R with the orange play
// mark (03_Standalone_R) and the bracketed ROTH MEDIA words
// (02_Primary_Wordmark). ONE per spot, never both side by side (Brandon:
// "we do not need both of these logos in the same spot"):
//   show="r"     the top menu of every page (the default)
//   show="word"  footers and the cards, where the name needs to be read
// Web-size copies live in public/brand. Two tones ride along and CSS picks
// one: white on the dark site, black inside a light gallery skin or with
// tone="light". The pack is PNG only (no SVG), so both are images.
// Size: `height` is the mark's height (34px on phones, 40px from tablet up
// for the R by default).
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

export default function BrandLogo({ height = null, tone = "auto", show = "r", className = "" }) {
  const word = show === "word";
  return (
    <span className={`brand-logo brand-logo--${tone} brand-logo--show-${word ? "word" : "r"} ${className}`.trim()} role="img" aria-label="Roth Media" style={height ? { "--logo-h": typeof height === "number" ? `${height}px` : height } : undefined}>
      {word ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand-logo-w brand-logo-dark" src="/brand/wordmark-on-dark.png" alt="" width={WORD.w} height={WORD.h} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand-logo-w brand-logo-light" src="/brand/wordmark-on-light.png" alt="" width={WORD.w} height={WORD.h} loading="lazy" />
        </>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand-logo-r brand-logo-dark" src="/brand/r-on-dark.png" alt="" width="426" height="320" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand-logo-r brand-logo-light" src="/brand/r-on-light.png" alt="" width="426" height="320" loading="lazy" />
        </>
      )}
    </span>
  );
}
