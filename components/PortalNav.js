import Link from "next/link";
import BrandMark from "./BrandMark";

// The signed-in app bar — identical on every portal screen so the site
// behaves like an application: primary nav on the left, identity +
// Sign out always visible top-right, active page highlighted.
// On a phone (app/theme/portal.css) the tabs drop to a second row under
// the logo + Account + Sign out, so nothing overlaps at 375px.
// brand: the client has a brand palette — the home becomes their business
// home ("Home") and "Your brand" joins the tabs.

// Phone tab-bar icons (2026-11-09): 22px line drawings in the text color.
const ICONS = {
  home: <path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z" />,
  photos: <><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4" /></>,
  brand: <><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.9 1.4-1.9-.5-1.2.3-2.4 1.6-2.4H17a3.5 3.5 0 0 0 3.5-3.5c0-5.2-3.8-9.2-8.5-9.2z" /><circle cx="7.8" cy="11" r="1.1" /><circle cx="10.5" cy="7.6" r="1.1" /><circle cx="14.8" cy="7.8" r="1.1" /></>,
  days: <><rect x="3.5" y="9" width="17" height="11" rx="2" /><path d="m3.8 9 15.6-4.2.6 2.3L4.4 11.3zM8.2 7.8l2.6 2.6M13 6.5l2.6 2.6" /></>,
  brief: <><rect x="5" y="4.5" width="14" height="16" rx="2" /><path d="M9 4.5V3.5h6v1M8.5 10h7M8.5 13.5h7M8.5 17h4" /></>,
  shop: <><path d="M5.5 8h13l-1 12h-11z" /><path d="M9 10V7a3 3 0 0 1 6 0v3" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  studio: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  chat: <path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-4.5 3.5V16.5a2 2 0 0 1-2-2z" />,
  call: <path d="M6.5 3.5h3.4l1.4 4.4-2.2 1.5a11.5 11.5 0 0 0 5.5 5.5l1.5-2.2 4.4 1.4v3.4a2 2 0 0 1-2 2A15.5 15.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2z" />,
  crew: <path d="M3.5 7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />,
};
const Ico = ({ name, size = 22 }) => (
  <svg className="pnav-ico" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

export default function PortalNav({ email, isAdmin = false, isStaff = false, active = "", extra = null, brand = false, asId = "" }) {
  // asId: Brandon is looking at this client's home ("See what she sees").
  // The links that stay on the home keep it.
  const home = (qs = "") => "/portal" + (asId ? `?as=${asId}${qs ? `&${qs}` : ""}` : qs ? `?${qs}` : "");
  const cls = (key) => (active === key ? "pnav-link is-active" : "pnav-link");
  const biz = brand && !isAdmin && !isStaff;
  // A client (not Brandon, not crew). 2026-12-04, Brandon on the client's top
  // menu: "I don't like it up here. I prefer they see what I see, or akin to
  // it, but geared toward them." So a client's pages come out of the top bar
  // and sit in a row under it, a small drawn symbol beside each name and an
  // orange line under the open one, like his Command Center row. The top bar
  // keeps the logo, Settings and Sign out. Phones keep the bar at the bottom.
  const client = !isAdmin && !isStaff;
  // One list of tabs, shown twice: in the top bar (desktop) and, on a phone,
  // as an app-style bar along the bottom with icons (app/theme/portal.css).
  const tabs = [
    // Brandon's own top bar has no Galleries word (2026-12-04: "No need for
    // the galleries button here because there's already a galleries button
    // below it"). His Galleries is the first tab of the Command Center row.
    isStaff
      ? { key: "crew", href: "/portal/crew", full: "My projects", short: "Projects", icon: "crew" }
      : !isAdmin && { key: "galleries", href: home(), full: "Home", short: "Home", icon: "home" },
    // "Your brand" left the client menu 2026-11-24 (Brandon: the brand palette
    // isn't needed right now). /portal/brand still works by link.
    biz && { key: "days", href: home("tab=shoots"), full: "Projects", short: "Projects", icon: "days", title: "Your projects and the scripts we film from" },
    !isAdmin && !isStaff && !biz && { key: "brief", href: "/portal/brief", full: "Your brief", short: "Brief", icon: "brief", title: "Your shoot brief — the questions I plan the day from" },
    // 2026-11-30: for a business client the Shop link opens the tappable
    // Services & prices list (Brandon: "push that in place of the current
    // one"). The old Shop held the old packages (Full Day $1,100…), which no
    // longer match his price list. Wedding and portrait clients keep their Shop.
    !isAdmin && !isStaff && (biz
      ? { key: "shop", href: home("tab=menu"), full: "Shop", short: "Shop", icon: "shop", title: "Everything I offer, with prices. Tap to build your list" }
      : { key: "shop", href: "/portal/shop", full: "Shop", short: "Shop", icon: "shop", title: "Packages and extras you can book — your cart, pay, or ask" }),
    // "Your calendar" left the client menu 2026-11-30 (Brandon doesn't want a
    // calendar for clients); booking a call took its place.
    !isAdmin && !isStaff && { key: "call", href: "/portal/call", full: "Book a call", short: "Call", icon: "call", title: "Pick a time for a call with Brandon" },
    !isAdmin && !isStaff && { key: "chat", href: "/portal/chat", full: "Chat", short: "Chat", icon: "chat", title: "Chat with Brandon: questions, dates, ideas" },
    isAdmin && { key: "admin", href: "/portal/admin/inbox", full: "Studio", short: "Studio", icon: "studio" },
  ].filter(Boolean);
  return (
    <>
    <nav className="rm-nav portal-nav portal-appbar" aria-label="Portal navigation">
      <Link href={isAdmin ? "/portal/admin" : isStaff ? "/portal/crew" : "/portal"} className="brand" aria-label="Roth Media">
        {/* just the R in the menu (one logo per spot, 2026-11-30) */}
        <span className="brand-chip"><BrandMark /></span>
      </Link>
      <ul className="nav-links" role="list">
        {!client && tabs.map((t) => (
          <li key={t.key} className="pnav-tab">
            <Link className={cls(t.key)} href={t.href} title={t.title} aria-current={active === t.key ? "page" : undefined}>
              {t.full}
            </Link>
          </li>
        ))}
        {/* One tap to his QR code from any page, phones too (2026-12-05: "I
            also just need an easier way to get to that QR code"). Not a
            .pnav-tab, so the phone bar keeps it. */}
        {isAdmin && (
          <li className="pnav-qr">
            <Link className={cls("qr")} href="/portal/admin/card" title="Your QR code, to show someone" aria-current={active === "qr" ? "page" : undefined}>
              QR code
            </Link>
          </li>
        )}
        {extra}
        <li className="pnav-me">
          <Link
            className={"pnav-user" + (active === "account" ? " is-active" : "")}
            href="/portal/account"
            title="Settings: your details, password, card, addresses"
          >
            <span className="pnav-user-email">{email}</span>
            <span className="pnav-user-short">Settings</span>
          </Link>
        </li>
        <li className="pnav-me">
          <form action="/auth/signout" method="post">
            <button type="submit" className="portal-signout">
              Sign out
            </button>
          </form>
        </li>
      </ul>
    </nav>
    {client && (
      <nav className="pnav-row" aria-label="Your pages">
        {tabs.map((t) => (
          <Link key={t.key} className={"pnav-rt" + (active === t.key ? " is-active" : "")} href={t.href} title={t.title} aria-current={active === t.key ? "page" : undefined}>
            <Ico name={t.icon} size={18} />
            <span>{t.full}</span>
          </Link>
        ))}
      </nav>
    )}
    {/* Studio stays off the phone bar: Brandon has the floating "← Studio" pill
        (2026-11-09), so he gets no bottom bar at all. */}
    {!isAdmin && (
      <nav className="pnav-bottom" aria-label="Pages">
        {tabs.map((t) => (
          <Link key={t.key} className={"pnav-bt" + (active === t.key ? " is-active" : "")} href={t.href} aria-current={active === t.key ? "page" : undefined}>
            <span className="pnav-bt-ico"><Ico name={t.icon} /></span>
            <span className="pnav-bt-label">{t.short}</span>
          </Link>
        ))}
      </nav>
    )}
    </>
  );
}
