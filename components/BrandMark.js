// The standalone R (2026-11-30): the brushed R with the orange play mark,
// from Brandon's brand pack. For tight spots where the full wordmark
// (components/BrandLogo.js) won't fit. Sized by height: 1.5em unless the
// spot sets its own.
export default function BrandMark() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="brand-r" src="/brand/r-on-dark.png" alt="" width="426" height="320" aria-hidden="true" />
  );
}
