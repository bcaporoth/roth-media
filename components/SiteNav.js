"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import BrandLogo from "./BrandLogo";
import { BrandHomeLink, PortalLoginLink } from "./SignedInLinks";

// The Cinema site header — the same plate the homepage wears, for every other page.
//
//   <SiteNav active="weddings" />                 solid plate (default)
//   <SiteNav active="business" overHero />        see-through while the page is at the top
//                                                 (use only when the first block is a .cx-hero photo)
//   <SiteNav cta={{ href: "/quote?for=wedding", label: "Build my quote" }} />
//   <SiteNav cta={null} />                        login only (e.g. on the quote page itself)
//
// Logo, one quiet link, and the Client login button. Nothing else (Brandon, 2026-12-23:
// "too much at the header… only for login and the essentials"). No phone menu: the other
// links and the phone number are in the footer.
// active="portal" is the login page itself, so the login button is left off there.
// It is position: fixed and var(--nav-h) tall: wrap the page in .cx-page (adds the top padding),
// or .cx-page.cx-page--hero when a .cx-hero runs underneath it.
// Works with no JS: the plate is solid.

export default function SiteNav({ active = "", overHero = false, cta = { href: "/quote?for=business", label: "Get started" } }) {
  const ref = useRef(null);

  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const onScroll = () => nav.classList.toggle("is-top", window.scrollY < 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <header ref={ref} className={"cx-nav" + (overHero ? " cx-nav--over" : "")}>
      <BrandHomeLink className="cx-brand">
        <BrandLogo />
      </BrandHomeLink>
      <nav className="cx-nav-links" aria-label="Main navigation">
        {cta && <Link href={cta.href} className="cx-nav-start">{cta.label}</Link>}
        {active !== "portal" && <PortalLoginLink className="cx-btn cx-btn--light cx-btn--sm cx-nav-login" />}
      </nav>
    </header>
  );
}
