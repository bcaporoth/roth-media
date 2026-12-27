"use client";

// "Skip to the main part": the first thing the Tab key reaches on every page,
// so keyboard and screen reader users don't go through the menu each time.
export default function SkipLink() {
  function go(e) {
    const main = document.querySelector("main");
    if (!main) return;
    e.preventDefault();
    main.setAttribute("tabindex", "-1");
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: "start" });
  }
  return <a href="#main" className="skip-link" onClick={go}>Skip to main content</a>;
}
