import "../app/theme/portal.css";
import MusicCard from "./MusicCard";
import WebsiteCard from "./WebsiteCard";
import PlanCard from "./PlanCard";
import Link from "next/link";
import SaveCardButton from "./SaveCardButton";
import PortalMenu from "./PortalMenu";
import { PACKAGES, ADDONS } from "../lib/packages";
import SiteNav from "./SiteNav";
import SiteFooter from "./SiteFooter";
import Reveal from "./Reveal";
import ShareAlbumLink from "./ShareAlbumLink";
import PortalNav from "./PortalNav";
import LineIcon from "./LineIcon";
import GalleryDays from "./GalleryDays";
import ClientCalendar from "./ClientCalendar";
import GuestInvite from "./GuestInvite";
import NotesThread from "./NotesThread";
import GiftLinkCopy from "./GiftLinkCopy";
import HeroFilm from "./HeroFilm";
import { KIND_LABEL, STATUSES, STATUS_LABEL } from "../lib/content-plan";
import { titleSize, mediaCounts } from "../lib/gallery-title";
import { projectLine } from "../lib/project-items";

// The client side of the portal, in the Cinema design: the lobby (signed
// out), the client home, the account page and the gallery "premiere".
// Pure presentation: pages fetch + sign everything and pass it in, so the
// same views render with real data or with a preview's sample data.

function Arrow() {
  return (
    <svg className="cx-arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DownIcon() {
  return (
    <svg className="pt-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M12 4v11M6.5 10.5 12 16l5.5-5.5M5 20h14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── Signed out: the lobby. Photo on one side, the desk on the other. ──
export function PortalLobby({ kicker = "Client Portal", title, lede, children }) {
  return (
    <>
      <SiteNav active="portal" cta={null} />
      <main className="cx-page pt-page pt-lobby">
        <figure className="pt-lobby-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/photos/22-wedding-the-first-dance.jpg"
            alt="A couple's first dance under string lights in a barn, in black and white"
            fetchPriority="high"
          />
          <figcaption>The first dance</figcaption>
        </figure>
        <section className="pt-lobby-desk">
          <div className="pt-lobby-inner">
            <p className="cx-kick">{kicker}</p>
            <h1 className="cx-h1 pt-lobby-title">{title}</h1>
            <p className="cx-lede">{lede}</p>
            {children}
          </div>
        </section>
      </main>
      <SiteFooter slim />
    </>
  );
}

// ── Signed in: app bar + page + slim footer. ──
export function PortalFrame({ nav, className = "", children }) {
  return (
    <>
      <div className="pt-root">
        {nav}
        <main className={`cx-page pt-page ${className}`}>{children}</main>
      </div>
      <SiteFooter slim />
    </>
  );
}

// Signed in, but nothing to show yet (no client record).
export function PortalNotice({ nav, kicker = "Client Portal", title, children }) {
  return (
    <PortalFrame nav={nav} className="pt-notice">
      <div className="cx-wrap cx-wrap--narrow pt-head">
        <p className="cx-kick">{kicker}</p>
        <h1 className="cx-h1 cx-h1--long">{title}</h1>
        <p className="cx-lede">{children}</p>
      </div>
    </PortalFrame>
  );
}

function galleryMeta(g) {
  return (
    <>
      {g.shared ? "Shared with you · " : ""}
      {g.media_count} items
      {g.event_date &&
        ` · ${new Date(g.event_date).toLocaleDateString("en-US", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        })}`}
    </>
  );
}

// ── The shelf: newest album as the big poster, the rest underneath. ──
function GalleryShelf({ hostedGalleries, label = "Your galleries" }) {
  const [feature, ...rest] = hostedGalleries;
  return (
    <section className="cx-wrap pt-shelf" aria-label={label}>
      <Link href={`/portal/gallery/${feature.id}`} className="pt-feature">
        <span className="pt-feature-shot">
          {feature.coverUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={feature.coverUrl} alt="" />
              {feature.posterUrl && (
                <span
                  className="pt-feature-hd"
                  style={{ backgroundImage: `url(${feature.posterUrl})` }}
                  aria-hidden="true"
                />
              )}
            </>
          ) : (
            <span className="pt-poster-blank" aria-hidden="true" />
          )}
        </span>
        <span className="pt-feature-body">
          <span className="cx-kick">
            {feature.shared ? "Shared with you" : "Your gallery"}
          </span>
          <strong className="cx-h2 pt-feature-title">{feature.title}</strong>
          <span className="pt-feature-meta">{galleryMeta(feature)}</span>
          <span className="cx-btn cx-btn--light cx-btn--lg pt-feature-cta">
            Open gallery <Arrow />
          </span>
        </span>
      </Link>

      {rest.length > 0 && (
        <div className="pt-posters">
          {rest.map((g) => (
            <Link
              href={`/portal/gallery/${g.id}`}
              className="pt-poster cx-reveal"
              key={g.id}
            >
              <span className="pt-poster-shot">
                {g.coverUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={g.coverUrl} alt="" loading="lazy" />
                ) : (
                  <span className="pt-poster-blank" aria-hidden="true" />
                )}
              </span>
              <span className="pt-poster-caption">
                <strong>{g.title}</strong>
                <span>{galleryMeta(g)}</span>
              </span>
              <span className="pt-poster-go" aria-hidden="true">
                Open <Arrow />
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

// ── Gallery links (outside albums) + payments. ──
function Ledger({ galleries, payments, total, money, dateFmt, hasHosted }) {
  const hasLinks = galleries.length > 0;
  const hasPayments = payments.length > 0;
  if (!hasLinks && !hasPayments) return null;
  return (
    <section
      className={
        "cx-wrap pt-ledger" + (hasLinks && hasPayments ? " pt-ledger--two" : "")
      }
    >
      {hasLinks && (
        <div className="pt-ledger-col cx-reveal">
          <h2 className="cx-kick pt-ledger-title">
            {hasHosted ? "More links" : "Your galleries"}
          </h2>
          <ul className="cx-rows pt-links">
            {galleries.map((g) => (
              <li key={g.id} className="cx-row">
                <a href={g.url} target="_blank" rel="noopener noreferrer">
                  <span className="cx-row-name">{g.title}</span>
                  <span className="pt-links-go" aria-hidden="true">Open ↗</span>
                </a>
                {g.note && <span className="pt-note">{g.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasPayments && (
        <div className="pt-ledger-col cx-reveal">
          <h2 className="cx-kick pt-ledger-title">Payments</h2>
          <ul className="cx-rows pt-payments">
            {payments.map((p) => (
              <li key={p.id} className="cx-row">
                <span className="pt-pay-what">
                  {dateFmt(p.paid_on)}
                  {p.note && <span className="pt-note"> — {p.note}</span>}
                </span>
                <span className="cx-row-price">{money(p.amount_cents)}</span>
              </li>
            ))}
          </ul>
          <p className="pt-total">
            <span>Total with Roth Media</span>
            <span className="cx-num">{money(total)}</span>
          </p>
        </div>
      )}
    </section>
  );
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ── The client home. Every client gets this one since 2026-12-04 (Brandon,
// on Sara's old "Hi, Sara" home next to Nichol's: "update the other clients
// so that everyone is very similar. I prefer seeing the buttons at the top").
// It began as the business home, so the names below still say "business". ──
// For clients with a brand palette (business clients). Two cards — the
// brand palette and the shoot brief — sit above the content while either
// still needs filling in, and drop below it once both are done, so the
// page always leads with what they most need right now.
//   brand: { done, of, next: [first missing label], colors: [{hex, role, name}],
//            logo: url|null, words: [string] }
//   brief: false (none yet) | { when: "October 3" }
export function PortalBusinessHome({
  nav,
  name,
  hostedGalleries = [],
  galleries = [],
  payments = [],
  total = 0,
  money,
  dateFmt,
  brand,
  brief = false,
  plan = null,
  days = [],
  projects = [], // lib/project-items.js groupProjects: Now, Coming up, Done, each project with its gallery, bills and forms
  next = [],
  clientName = "",
  months = [],
  clientId = "",
  place = "",
  gifts = null,
  agreements = [],
  menu = null,
  tab = "gallery",
  formTodo = null, // { text, href }: a form they still have to fill in
  preview = null, // Brandon looking at this client's home: { id, name }
  kick = "Your business portal", // wedding and portrait clients: "Client Portal"
  needPhone = false, // no phone on file: a small "+ Add your phone number" line under their name
  musicLink = "", // their Epidemic Sound invite link: the "Clear my video" card (lib/music-link.js)
  website = "", // the site Brandon built them: the "View your website" card (lib/website-link.js)
  hasFilm = false, // one of their galleries has a film: the card shows even with no invite link
  plans = [], // their monthly plan, live from Stripe: the "Your plan" card (lib/plan-status.js)
}) {
  const asQs = preview ? `&as=${preview.id}` : "";
  const hasHosted = hostedGalleries.length > 0;
  const hasLinks = galleries.length > 0;
  const albums = hostedGalleries.length + galleries.length;
  const items = hostedGalleries.reduce((n, g) => n + (g.media_count || 0), 0);
  const hasMoney = Boolean(gifts) || payments.length > 0;
  // Bills and quotes go under "Quotes & payments"; things to read and sign,
  // and the questions about them, under "Forms".
  const waiting = agreements.filter((x) => x.state === "todo" && x.href);
  const bills = agreements.filter((x) => x.money);
  const papers = agreements.filter((x) => !x.money || (x.kind !== "invoice" && x.kind !== "quote"));
  const billsTodo = bills.filter((x) => x.state === "todo").length;
  const papersTodo = papers.filter((x) => x.state === "todo" && !x.money).length + (formTodo ? 1 : 0);

  // 2026-12-04, Brandon: "the main concerns for the clients are literally
  // the forms, the gallery, and their projects" plus quotes and payments, and
  // "easily pay and easily view their galleries". So the home is: a Pay card
  // for anything waiting, then the same four tabs he has on their Command
  // Center page. Settings stays in the top bar. Services & prices left the
  // tab row (the Shop link in the menu opens it; ?tab=menu still works).
  // Projects only shows once there is one.
  const nProjects = projects.reduce((n, g) => n + g.projects.length, 0);
  const nLive = projects.filter((g) => g.key !== "done").reduce((n, g) => n + g.projects.length, 0);
  const TABS = [
    ["gallery", "Galleries", "image", albums || null, true],
    // 2026-12-17, Brandon: "everything I do is a project". The number is how
    // many are going on now or coming up.
    ["shoots", "Projects", "camera", nLive || null, nProjects > 0 || Boolean(plan)],
    ["forms", "Forms", "page", papersTodo || null, true],
    ["money", "Quotes & payments", "dollar", billsTodo || null, true],
  ].filter((t) => t[4]);
  // Old links: ?tab=agreements (to-do strip, emails), ?tab=gifts (walk-in
  // gift card), ?tab=plans (the old monthly tiers), ?tab=calendar (gone).
  const asked = tab === "plans" ? "menu" : tab === "gifts" ? "money" : tab === "agreements" ? (billsTodo || !papers.length ? "money" : "forms") : tab;
  const at = ["shoots", "gallery", "menu", "forms", "money"].includes(asked) && (asked !== "menu" || menu) ? asked : "gallery";

  return (
    <PortalFrame nav={nav} className="pt-home pt-biz pt-biz--simple">
      <Reveal />
      <PreviewBar preview={preview} />
      <header className="cx-wrap pt-head">
        <p className="cx-kick">{kick}</p>
        <h1 className="cx-h1 cx-h1--long">{name}</h1>
        {/* Brandon's client page has "+ Add their number"; this is the client's
            side of it. It opens Settings at the Phone box. While Brandon is
            only looking (preview) it is plain words, not a link. */}
        {needPhone && (
          <p className="pt-addphone">
            {preview ? <span>+ Add your phone number</span> : <a href="/portal/account#st-phone">+ Add your phone number</a>}
          </p>
        )}
      </header>

      {/* On the home (Galleries) only: the other tabs list them in their own place. */}
      {at === "gallery" && <PayCards items={waiting} />}
      {at === "gallery" && <PlanCard plans={plans} preview={Boolean(preview)} />}
      {at === "gallery" && <WebsiteCard href={website} preview={Boolean(preview)} />}
      {at === "gallery" && <MusicCard href={musicLink} preview={Boolean(preview)} ask={hasFilm ? {} : null} />}
      <NextStrip items={next.slice(0, 2)} />

      <nav className="cx-wrap pt-traywrap" aria-label="Your portal">
        <div className="pt-tray">
          {TABS.map(([k, label, icon, n]) => (
            <Link key={k} href={`/portal?tab=${k}${asQs}`} scroll={false} className={"pt-trayb" + (at === k ? " is-on" : "")} aria-current={at === k ? "page" : undefined}>
              <LineIcon name={icon} size={18} className="pt-trayicon" />
              <span className="pt-traylabel">{label}{n ? <em>{n}</em> : null}</span>
            </Link>
          ))}
        </div>
      </nav>

      {at === "shoots" && (
        <>
          {nProjects > 0
            ? <ProjectsSection groups={projects} />
            : <section id="days" className="cx-wrap"><p className="pt-empty">No projects to show yet. Your galleries, forms and quotes are in the tabs above.</p></section>}
          {plan && <PlanSection plan={plan} />}
        </>
      )}

      {at === "gallery" && (
        <>
          <section id="content" className="pt-biz-content" aria-labelledby="pt-biz-content-h">
            <div className="cx-wrap pt-biz-sechead">
              <h2 id="pt-biz-content-h" className="cx-kick">Your galleries</h2>
              {albums > 0 && (
                <p className="pt-note">
                  {plural(albums, "gallery", "galleries")}{items ? ` · ${plural(items, "photo or video", "photos and videos")}` : ""}. Newest first.
                </p>
              )}
            </div>
            {hasHosted && <GalleryShelf hostedGalleries={hostedGalleries} label="Your content" />}
            {!hasHosted && !hasLinks && (
              <div className="cx-wrap">
                <p className="pt-empty">Your photos and videos show up here the moment they&apos;re ready.</p>
              </div>
            )}
          </section>
          {months.length > 0 && <MonthsSection months={months} />}
          {hasLinks && <Ledger galleries={galleries} payments={[]} total={0} money={money} dateFmt={dateFmt} hasHosted={hasHosted} />}
        </>
      )}

      {at === "menu" && <MenuSection menu={menu} />}

      {at === "forms" && <FormsSection brief={brief} formTodo={formTodo} items={papers} />}

      {at === "money" && (
        <>
          <AgreementsSection
            id="money"
            title="Quotes and payments"
            items={bills}
            note={billsTodo
              ? `${billsTodo} waiting for you. Tap the button to pay by card, Apple Pay or Google Pay.`
              : bills.length
                ? "Nothing to pay right now. These are the ones you already paid."
                : "Nothing to pay right now. When Brandon sends you a quote or a bill, it shows up here with a Pay button."}
          />
          {gifts && <GiftCards gifts={gifts} name={name} />}
          {hasMoney && <Ledger galleries={[]} payments={payments} total={total} money={money} dateFmt={dateFmt} hasHosted={hasHosted} />}
        </>
      )}

      <footer className="cx-wrap pt-biz-foot">
        <p className="pt-biz-help">
          Need something? <Link href="/portal/chat">Chat with me</Link> or text{" "}
          <a href="tel:+18455494425">845-549-4425</a>.
        </p>
        <SaveCardButton where="portal" lead="Save my contact" />
      </footer>
    </PortalFrame>
  );
}

// A walk-in's two gift cards (lib/walkin.js): theirs comes off a quote in
// Studio; the friend's is their ordinary referral link, in the words the
// referral program already uses (lib/referral-rules.js).
function GiftCards({ gifts, name }) {
  const f = gifts.friend;
  return (
    <section id="gifts" className="cx-wrap pt-gifts" aria-labelledby="pt-gifts-h">
      <div className="pt-biz-sechead">
        <h2 id="pt-gifts-h" className="cx-kick">Your gift cards</h2>
      </div>
      <div className="pt-biz-grid">
        <article className={"pt-gift" + (gifts.used ? " is-used" : "")}>
          <p className="pt-gift-for">For {name || "you"}</p>
          <p className="pt-gift-amt">${gifts.amount}</p>
          <p className="pt-gift-what">
            {gifts.used
              ? `Used on ${gifts.used}.`
              : `${gifts.from ? `A gift from ${gifts.from}. ` : ""}Use it when you want: tick it on any quote from Brandon.`}
          </p>
          {!gifts.used && <a className="cx-btn cx-btn--light cx-btn--lg pt-biz-btn" href="/quote?for=business">Ask for a quote <Arrow /></a>}
        </article>
        {f && (
          <article className="pt-gift pt-gift--friend">
            <p className="pt-gift-for">{f.kick}</p>
            <p className="pt-gift-amt">${gifts.amount}</p>
            <p className="pt-gift-what">{f.body}</p>
            <GiftLinkCopy link={f.link} />
            <a className="pt-gift-text" href={`sms:?&body=${encodeURIComponent(f.sms)}`}>{f.button} <Arrow /></a>
          </article>
        )}
      </div>
    </section>
  );
}

// The content plan Brandon published from Studio (lib/content-plan.js):
// each piece, what gets filmed, and where it is right now.
// What's next: the one strip at the top of the portal — what's waiting on
// them, what's waiting on Brandon, what's coming up. Built server-side in
// app/portal/page.js; nothing shows when there's nothing to do.
// Agreements tab: everything Brandon has sent this client to sign or pay,
// waiting ones first (lib/portal-agreements.js).
// The menu (2026-11-30, Brandon: "this page needs to be the grocery list or
// the menu of things I have to offer… different sections and categories…
// let's just see all the prices, and then we can hide them later"). It took
// the place of the three monthly tiers. Prices come from the same list the
// quote builder uses (lib/quotes-server getQuoteSettings: his hourly rate and
// his blocks), so the menu and a quote can never disagree: a block's price is
// its flat fee, plus its minutes × the rate for the by-the-hour ones. A block with no price yet
// says "Priced in your quote". Blocks he adds in the Command Center that
// aren't in a section below land under "More".
// 2026-11-30 (later), Brandon: "simplify this into just three things and then
// the add-ons." A client picks ONE session (time on site with the pieces that
// fit in it), then taps add-ons. `pick` makes a section choose-one and draws
// its rows as three big cards. The filming-only day blocks and the lines with
// no price yet are for Brandon's own quotes, so they stay off this list.
const MENU_SECTIONS = [
  { title: "Pick a project", pick: "session", ids: ["project-small", "project-big"] },
  { title: "Add-ons", ids: ["coverage", "rush"], foot: "If what you add won't fit in your project's time, an extra hour is $125. That gets set in your quote." },
  // 2026-12-04: real estate has its own short list of three: the drone, the
  // inside of the house, or the whole house for a little less.
  { title: "Real estate", ids: ["drone", "homevideo", "house-all"] },
  { title: "Ads, posting & website", ids: ["ads", "posting", "website"] },
];
// "upkeep" (2026-12-07) is Brandon's own billing button: the website row already says what upkeep costs each month.
const MENU_HIDE = ["halfday", "fullday", "photos", "headshots", "lighting", "mics", "second", "highlight", "interview", "upkeep"];
// What a line is called on the client's list (the quote builder keeps its own names).
const MENU_NAME = { "project-small": "Small project", "project-big": "Big project", reel: "Extra reel", shortfilm: "Extra short film", photoset: "Photo set", coverage: "Extra hour on site", homevideo: "Inside the house", "house-all": "The whole property" };
const MENU_NOTE = { coverage: "One more hour of filming" };
const MENU_UNIT = { job: "per project", each: "each" };
const MENU_NO_UNIT = ["halfday", "fullday", "project-small", "project-big"]; // "Small project $450" needs no "per session" after it
// Paid every month, not once (Brandon 2026-11-30: ads are "225 per project,
// and that's what you'll pay per month").
const MENU_MONTHLY = ["ads", "posting", "upkeep"];
// Things you either want or don't (no "how many"): one tap on, one tap off.
const MENU_SINGLE_UNITS = ["job", "site"];
// Good to know, without anything about tiers.
const MENU_NOTES = [
  "Your quote is built from this list. The price is in writing before we shoot.",
  "One round of changes on each reel.",
  "Unused reels don't carry over to the next month.",
  "Replying to comments and messages isn't included.",
  "Ads are optional.",
  "If you add ads, you pay Facebook for the ad budget directly, on your own card. That is on top of my fee.",
];
// Wedding and portrait clients (2026-11-30, Brandon: "change it for wedding
// and portrait clients too"): their Shop is this same tappable list, with
// the wedding and portrait packages and extras (the prices the old Shop
// showed them, from lib/packages.js).
// Every section carries a `group` (business, wedding, family). The buttons
// at the top of the list ("Show me: Business · Weddings · Portraits ·
// Everything", Brandon: "a couple of buttons… they can change what they end
// up seeing") filter by it. `lead` is the group a client starts on.
const PERSONAL_TITLE = { wedding: "Weddings", family: "Portraits" };
const firstBit = (s) => String(s || "").split(" — ")[0];
function personalSections(order) {
  return order.filter((cat) => PERSONAL_TITLE[cat]).map((cat) => ({
    title: PERSONAL_TITLE[cat],
    group: cat,
    foot: "",
    rows: [
      ...(PACKAGES[cat] || []).map((p) => ({ key: `${cat}-${p.id}`, name: p.name, note: p.scope || "", price: p.price, free: "", unit: "", single: true, monthly: false, monthlyAdd: 0 })),
      ...(ADDONS[cat] || []).filter((a) => !a.hidden && !a.alt).map((a) => ({
        key: `${cat}-add-${a.id}`, name: a.name,
        note: a.price === 0 ? "" : firstBit(a.get),
        price: a.price, free: a.price === 0 ? firstBit(a.get) : "", // "Free with your wedding"
        unit: "", single: true, monthly: false, monthlyAdd: 0,
      })),
    ],
  }));
}
// The rows are worked out here on the server; components/PortalMenu.js makes
// them tappable and keeps the client's list and running total.
export function MenuSection({ menu, lead = "business", preview = false }) {
  const rate = Number(menu?.rate) || 0;
  const blocks = Array.isArray(menu?.blocks) ? menu.blocks : [];
  const priceOf = (b) => ((Number(b.shoot) || 0) + (Number(b.edit) || 0)) / 60 * rate + (Number(b.flat) || 0);
  const row = (b) => {
    // "Set your price" is Brandon's own reminder in the quote builder, never shown to a client.
    const note = MENU_NOTE[b.id] || (/set your price/i.test(b.note || "") ? "" : b.note || "");
    const monthly = MENU_MONTHLY.includes(b.id);
    const add = monthly ? null : /\$(\d+)\s+a month/i.exec(note); // "Then $50 a month" on the website
    return {
      key: b.id,
      name: MENU_NAME[b.id] || b.name,
      note,
      price: priceOf(b),
      unit: monthly ? "a month" : MENU_NO_UNIT.includes(b.id) ? "" : MENU_UNIT[b.unit] || `per ${b.unit}`,
      single: MENU_SINGLE_UNITS.includes(b.unit),
      monthly,
      monthlyAdd: add ? Number(add[1]) : 0,
    };
  };
  const used = new Set();
  const business = MENU_SECTIONS.map((sec) => {
    const rows = sec.ids.map((id) => blocks.find((b) => b.id === id)).filter(Boolean).map((b) => { used.add(b.id); return { ...row(b), pick: sec.pick || "", single: sec.pick ? true : row(b).single }; });
    return { title: sec.title, group: "business", pick: sec.pick || "", rows, foot: sec.foot || "" };
  });
  const more = blocks.filter((b) => !used.has(b.id) && !MENU_HIDE.includes(b.id)).map(row);
  if (more.length) business.push({ title: "More", group: "business", rows: more, foot: "" });
  // Under "Everything", the client's own kind of work comes first.
  // 2026-12-04, Brandon was afraid clients "will not understand what tab
  // they're inside of": a wedding client left on Business wonders where the
  // wedding prices went. So a client sees only their own kind of list, with
  // no "Show me" buttons: business clients the business list, wedding and
  // portrait clients the Weddings and Portraits lists. Brandon (preview)
  // still gets the buttons so he can look at every list.
  const all = lead === "family" ? [...personalSections(["family", "wedding"]), ...business]
    : lead === "wedding" ? [...personalSections(["wedding", "family"]), ...business]
    : [...business, ...personalSections(["wedding", "family"])];
  const sections = preview ? all : all.filter((sec) => (lead === "business" ? sec.group === "business" : sec.group !== "business"));
  return (
    <section id="menu" className="cx-wrap pt-menu" aria-labelledby="pt-menu-h">
      <span id="plans" aria-hidden="true" />
      <PortalMenu sections={sections.filter((sec) => sec.rows.length)} notes={MENU_NOTES} switcher={preview} lead={["business", "wedding", "family"].includes(lead) ? lead : "business"} />
    </section>
  );
}

// "See what she sees": the strip Brandon gets at the top of a client's home
// while he is looking at it from the Command Center. Clients never get it.
function PreviewBar({ preview }) {
  if (!preview) return null;
  const first = (preview.name || "").trim().split(/\s+/)[0] || "this client";
  return (
    <div className="cx-wrap">
      <p className="pt-preview" role="status">
        <span><strong>You are seeing what {first} sees.</strong> Only you can open this.</span>
        <a href={`/portal/admin/clients/${preview.id}`}>Back to {first}&apos;s page</a>
      </p>
    </div>
  );
}

// What the button on a waiting bill says: the amount when it is only a
// payment ("Pay $175"), otherwise the usual words ("Read and sign").
const goLabel = (x) => (x.state === "todo" && x.amount && (x.kind === "invoice" || /^Signed/.test(x.status || "")) ? `Pay ${x.amount}` : x.go);
// A bill is named for what it is for ("Drone photos and video"), not "Invoice".
const paperTitle = (x) => (x.kind === "invoice" && x.what ? x.what : x.title);

// Anything waiting on the client, at the very top of their home, each with
// one big button (2026-12-04, Brandon: "easily pay"). Shows three at most.
function PayCards({ items }) {
  const list = (items || []).filter((x) => x.state === "todo" && x.href).slice(0, 3);
  if (!list.length) return null;
  return (
    <section className="cx-wrap pt-pay" aria-label="Waiting for you">
      <ul className="pt-pay-list">
        {list.map((x) => (
          <li key={x.key} className="pt-pay-card">
            <div className="pt-pay-main">
              <span className="pt-pay-kick">{x.status}</span>
              <strong className="pt-pay-title">{paperTitle(x)}</strong>
              <span className="pt-pay-detail">{x.detail}</span>
            </div>
            <a className="pt-pay-go" href={x.href}>{goLabel(x)}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}

// "Clear my video" (2026-12-08, Brandon: "put this link as a button
// somewhere on our clients' page ... extremely simple for them"). The music
// in their video is licensed through Brandon's Epidemic Sound plan, but a
// post only stops getting flagged once its link is on his list. The button
// opens Epidemic's own page for this client (no sign-in there), where they
// paste the link to their post. Shows only when Brandon has put their link
// on their page in Studio. Same look as a Pay card.
//
// 2026-12-10, Brandon: the safe list has to be "placed very conveniently...
// when they're posting their content or taking content... all they have to
// do is just copy and paste, and provide small directions", while paying and
// seeing their content stay "the most crucial things". So the card is slim
// (three short steps on one row), sits on the home under the bills, and
// shows again inside every gallery that has a video (`where="gallery"`),
// right where they save the file they are about to post.

function AgreementRows({ items }) {
  return items.map((x) => (
    <li key={x.key} className={"pt-agree-item is-" + x.state}>
      <div className="pt-agree-main">
        <span className="pt-agree-status">{x.state === "done" ? "✓ " : ""}{x.status}</span>
        <strong className="pt-agree-title">{paperTitle(x)}</strong>
        <span className="pt-agree-detail">{x.detail}</span>
        {x.note && <span className="pt-agree-detail">{x.note}</span>}
      </div>
      {x.href && (x.state === "todo"
        ? <a className="pt-pay-go" href={x.href}>{goLabel(x)}</a>
        : <a className="cx-btn pt-agree-go cx-btn--ghost" href={x.href}>{goLabel(x)} <Arrow /></a>)}
    </li>
  ));
}

function AgreementsSection({ items, id = "agreements", title = "Your agreements", note = "" }) {
  return (
    <section id={id} className="cx-wrap pt-agree" aria-labelledby={`pt-${id}-h`}>
      <div className="pt-biz-sechead">
        <h2 id={`pt-${id}-h`} className="cx-kick">{title}</h2>
        {note && <p className="pt-note">{note}</p>}
      </div>
      {items.length > 0 && <ul className="pt-agree-list"><AgreementRows items={items} /></ul>}
    </section>
  );
}

// Forms tab: the questions about them, then anything to read and sign.
function FormsSection({ brief, formTodo, items }) {
  const todo = items.filter((x) => x.state === "todo" && !x.money).length + (formTodo ? 1 : 0);
  return (
    <section id="forms" className="cx-wrap pt-agree" aria-labelledby="pt-forms-h">
      <div className="pt-biz-sechead">
        <h2 id="pt-forms-h" className="cx-kick">Your forms</h2>
        <p className="pt-note">{todo ? `${todo} waiting for you.` : "Nothing is waiting for you here."}</p>
      </div>
      <ul className="pt-agree-list">
        <li className={"pt-agree-item is-" + (formTodo ? "todo" : "done")}>
          <div className="pt-agree-main">
            <span className="pt-agree-status">{formTodo ? "Needs you" : "✓ Done"}</span>
            <strong className="pt-agree-title">About you</strong>
            <span className="pt-agree-detail">
              {formTodo ? "A few questions about you and what you are after. About 3 minutes." : brief ? `Last changed ${brief.when}. You can change anything, any time.` : "You can change your answers any time."}
            </span>
          </div>
          {formTodo
            ? <a className="pt-pay-go" href={formTodo.href}>Start</a>
            : <a className="cx-btn pt-agree-go cx-btn--ghost" href="/portal/brief">Open it <Arrow /></a>}
        </li>
        <AgreementRows items={items} />
      </ul>
    </section>
  );
}

// The client's progress bar: same idea as the one on their Command Center
// page, with their steps and one line saying what comes next.
function NextStrip({ items }) {
  if (!items || !items.length) return null;
  return (
    <section className="cx-wrap pt-next" aria-label="What's next">
      <ul className="pt-next-list">
        {items.map((it, i) => (
          <li key={i} className={"pt-next-item is-" + (it.who || "you")}>
            <span className="pt-next-who">{it.who === "brandon" ? "On Brandon" : it.who === "soon" ? "Coming up" : "On you"}</span>
            {it.href ? <a href={it.href} className="pt-next-text">{it.text} <span aria-hidden="true">→</span></a> : <span className="pt-next-text">{it.text}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

// This month's content (the retainer): the lineup with where each piece is,
// and the pay link while it's unpaid. Newest month first.
function MonthsSection({ months }) {
  const usd = (c) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  return (
    <section id="months" className="cx-wrap pt-months" aria-labelledby="pt-months-h">
      <div className="pt-biz-sechead">
        <h2 id="pt-months-h" className="cx-kick">Your content, month by month</h2>
        <p className="pt-note">Each piece moves planned → filmed → editing → delivered → posted. Questions or swaps: leave a note above.</p>
      </div>
      {months.map((m) => (
        <article key={m.id} className="pt-month">
          <div className="pt-month-head">
            <h3 className="pt-month-title">{m.label}</h3>
            <span className="pt-month-meta">{m.total} piece{m.total === 1 ? "" : "s"} · {m.done} done{m.price_cents ? ` · ${usd(m.price_cents)}` : ""}{m.paid_at ? " · paid ✓" : ""}</span>
            {!m.paid_at && m.pay_url && m.price_cents > 0 && <a className="cx-btn cx-btn--light pt-month-pay" href={m.pay_url}>Pay {usd(m.price_cents)} →</a>}
          </div>
          {m.intro && <p className="pt-month-intro">{m.intro}</p>}
          <ol className="pt-month-list">
            {m.items.map((it) => {
              const step = STATUSES.findIndex((s) => s.id === it.status);
              return (
                <li key={it.id} className={`pt-month-item is-${it.status}`}>
                  <span className="pt-plan-kind">{KIND_LABEL[it.kind]}</span>
                  <strong>{it.title || "Untitled"}</strong>
                  <ol className="pt-month-steps" aria-label="Status">
                    {STATUSES.map((s, i) => <li key={s.id} className={i < step ? "is-past" : i === step ? "is-now" : ""}>{s.label}</li>)}
                  </ol>
                  {it.when && <span className="pt-month-when">{it.when}</span>}
                </li>
              );
            })}
          </ol>
          {m.day_id && <a className="cx-link pt-month-day" href={`/portal/days/${m.day_id}`}>The shoot day and scripts →</a>}
        </article>
      ))}
    </section>
  );
}

// Their calendar, near the top of the portal: their dates, shoot days (🎬 →
// the scripts) and "Start a shoot day" on any date. Same component Brandon
// sees on their Studio profile.
function CalendarSection({ clientId, clientName, days, place = "" }) {
  return (
    <section id="calendar" className="cx-wrap pt-cal" aria-labelledby="pt-cal-h">
      <div className="pt-biz-sechead">
        <h2 id="pt-cal-h" className="cx-kick">Your calendar</h2>
        <p className="pt-note">Tap a day you can film and suggest it to Brandon. Shoot days he has set show with 🎬.</p>
      </div>
      <ClientCalendar mode="client" clientId={clientId} clientName={clientName} days={days ?? []} defaultLocation={place} />
    </section>
  );
}

// Shoot days: the scripts for a day of filming, written together. Opening
// one lands on the same page Brandon works from.
// The Projects tab (2026-12-17, Brandon: "everything I do is a project", and
// clients see "past, present and future" ones). Now, Coming up, Done; each
// project carries its own gallery, quote, bills and forms.
function ProjectsSection({ groups }) {
  const fmt = (d) => (d ? new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "");
  return (
    <section id="days" className="cx-wrap pt-projs" aria-label="Your projects">
      {groups.map((g) => (
        <div key={g.key} className={"pt-projgroup is-" + g.key}>
          <h2 className="cx-kick">{g.label}</h2>
          <ul className="pt-projlist">
            {g.projects.map((p) => {
              const line = projectLine(p);
              const todo = [...p.bills, ...p.forms].filter((x) => x.state === "todo" && x.href);
              return (
                <li key={p.id} className="pt-proj">
                  <a href={`/portal/days/${p.id}`} className="pt-proj-head">
                    {p.date && <span className="pt-day-when">{fmt(p.date)}</span>}
                    <strong className="pt-day-title">{p.title}</strong>
                    {line && <span className="pt-day-meta">{line}</span>}
                  </a>
                  {(p.galleries.length > 0 || todo.length > 0 || p.needs_plan) && (
                    <div className="pt-proj-things">
                      {p.needs_plan && <a className="pt-pay-go" href={`/portal/days/${p.id}#plan`}>Plan your shoot</a>}
                      {todo.map((x) => <a key={x.key} className="pt-pay-go" href={x.href}>{goLabel(x)}</a>)}
                      {p.galleries.map((gl) => (
                        <Link key={gl.id} href={`/portal/gallery/${gl.id}`} className="pt-proj-chip">
                          <LineIcon name="image" size={16} /> {p.galleries.length > 1 ? gl.title : "Open the gallery"}
                        </Link>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

// eslint-disable-next-line no-unused-vars
function DaysSection({ days }) {
  const fmt = (d) => (d ? new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric" }) : "Date to be set");
  const STATUS = { planning: "Planning", locked: "Locked in", filmed: "Filmed", delivered: "Delivered" };
  return (
    <section id="days" className="cx-wrap pt-days" aria-labelledby="pt-days-h">
      <div className="pt-biz-sechead">
        <h2 id="pt-days-h" className="cx-kick">Your shoot days</h2>
        <p className="pt-note">The scripts we film from — what you say, what you do, what the camera sees. Open a day, read it through, change anything, add an idea. I see every edit.</p>
      </div>
      <ul className="pt-days-list">
        {days.map((d) => (
          <li key={d.id} className={`pt-day-card is-${d.status}`}>
            <a href={`/portal/days/${d.id}`} className="pt-day-link">
              <span className="pt-day-when">{fmt(d.date)}</span>
              <strong className="pt-day-title">{d.title}</strong>
              <span className="pt-day-meta">{d.scripts} script{d.scripts === 1 ? "" : "s"}{d.scripts ? ` · ${d.ready} ready to film` : ""} · {STATUS[d.status] || d.status}</span>
              <span className="pt-day-open">Open →</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlanSection({ plan }) {
  const done = plan.items.filter((it) => it.status === "delivered").length;
  // "Reel 1", "Reel 2", "Promo video": numbered within a kind when there's more than one.
  const per = plan.items.reduce((m, it) => ({ ...m, [it.kind]: (m[it.kind] || 0) + 1 }), {});
  const seen = {};
  const label = (it) => (per[it.kind] > 1 ? `${KIND_LABEL[it.kind]} ${(seen[it.kind] = (seen[it.kind] || 0) + 1)}` : KIND_LABEL[it.kind]);
  return (
    <section id="plan" className="cx-wrap pt-plan" aria-labelledby="pt-plan-h">
      <div className="pt-biz-sechead">
        <h2 id="pt-plan-h" className="cx-kick">Your content plan</h2>
        <div className="pt-plan-top">
          {plan.price && <span className="pt-plan-price">{plan.price}</span>}
          <span className="pt-note">{plural(plan.items.length, "piece", "pieces")} · {done} delivered</span>
        </div>
        {plan.intro && <p className="pt-plan-intro">{plan.intro}</p>}
      </div>
      <ol className="pt-plan-list">
        {plan.items.map((it) => {
          const step = STATUSES.findIndex((s) => s.id === it.status);
          return (
            <li key={it.id} className={`pt-plan-item is-${it.status}`}>
              <div className="pt-plan-head">
                <span className="pt-plan-kind">{label(it)}</span>
                <span className="pt-plan-status">{STATUS_LABEL[it.status]}</span>
              </div>
              <h3 className="pt-plan-title">{it.title || KIND_LABEL[it.kind]}</h3>
              <span className="pt-plan-steps" role="img" aria-label={`Step ${step + 1} of ${STATUSES.length}: ${STATUS_LABEL[it.status]}`}>
                {STATUSES.map((s, j) => <i key={s.id} className={j <= step ? "is-on" : ""} />)}
              </span>
              {it.idea && <p className="pt-plan-idea">{it.idea}</p>}
              {(it.length || it.when) && <p className="pt-plan-meta">{[it.length, it.when].filter(Boolean).join(" · ")}</p>}
              {(it.hook || it.shots.length > 0 || it.on_camera) && (
                <details className="pt-plan-more">
                  <summary>What we&apos;ll film</summary>
                  {it.hook && <p><strong>First two seconds:</strong> {it.hook}</p>}
                  {it.shots.length > 0 && <ul>{it.shots.map((sh, k) => <li key={k}>{sh}</li>)}</ul>}
                  {it.on_camera && <p><strong>On camera:</strong> {it.on_camera}</p>}
                </details>
              )}
            </li>
          );
        })}
      </ol>
      {plan.needs.length > 0 && (
        <div className="pt-plan-needs">
          <h3 className="pt-plan-title">What I need from you</h3>
          <ul>{plan.needs.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </div>
      )}
      <p className="pt-note pt-plan-change">Want something changed? Text me at <a href="tel:+18455494425">845-549-4425</a>.</p>
    </section>
  );
}

// ── Account: set or change the password. ──
export function PortalAccount({ nav, email, setup = false, children }) {
  return (
    <PortalFrame nav={nav} className="pt-account">
      <div className="cx-wrap cx-wrap--mid pt-account-grid">
        <header className="pt-account-head">
          <p className="cx-kick">Your account</p>
          <h1 className="cx-h1 cx-h1--long">
            {setup ? "Choose your password." : "Change your password."}
          </h1>
          <p className="cx-lede">
            {setup
              ? `You're in as ${email}. Pick a password and that's it — from then on you sign in with your email and password, no email links.`
              : `Signed in as ${email}. Set a new password below — it takes effect immediately.`}
          </p>
        </header>
        <div className="pt-account-form">{children}</div>
      </div>
    </PortalFrame>
  );
}

// ── Gallery: the premiere. Cover as the poster, downloads up front. ──
export function PortalPremiere({
  skin,
  email,
  isAdmin = false,
  gallery,
  eyebrow,
  items = [],
  coverUrl = null,
  coverThumbUrl = null,
  zipUrl = null,
  lock = null,
  videoPoster = null,
  guestLink = null,
  hasBrand = false,
  onlineUntil = null,
  heroFilm = null,
  brandLogo = null,
  layout = "masonry",
  note = null,
  musicLink = "", // their Epidemic Sound invite link: the "Clear my video" card, when this gallery has a video
  children = null,
}) {
  const words = gallery.title.split(" ");
  const hasVideo = items.some((i) => i.kind === "video");
  const hasHero = Boolean(coverUrl || coverThumbUrl || heroFilm);
  return (
    <>
      {/* The app bar stays in the house fonts; the album's own design
          (font pairing + accent) starts below it. */}
      <div className="pt-root">
        <PortalNav
          email={email}
          isAdmin={isAdmin}
          brand={hasBrand}
          active="galleries"
          extra={
            <>
              {isAdmin && gallery.client_id && (
                <li className="pt-nav-extra">
                  <a className="pnav-link" href={`/portal/admin/clients/${gallery.client_id}`}>Client profile</a>
                </li>
              )}
              {zipUrl && (
                <li className="pt-nav-extra">
                  <a className="pnav-link" href={zipUrl}>Download all ↓</a>
                </li>
              )}
            </>
          }
        />
      </div>
      <div
        className={`${skin.className} pt-root pt-skin`}
        style={skin.style}
        data-accent={skin.design?.accent || "clay"}
      >
        {skin.fontHref && <link rel="stylesheet" href={skin.fontHref} />}

        <main className="cx-page pt-page pt-premiere">
          <header className={"cx-hero pt-prem-hero" + (hasHero ? "" : " pt-prem-hero--bare")}>
            {hasHero && (
              <div className="cx-hero-media pt-prem-media" aria-hidden="true">
                {!coverUrl && !coverThumbUrl && heroFilm?.poster && (
                  <div className="pt-prem-layer" style={{ backgroundImage: `url(${heroFilm.poster})` }} />
                )}
                {coverThumbUrl && (
                  <div className="pt-prem-layer" style={{ backgroundImage: `url(${coverThumbUrl})` }} />
                )}
                {coverUrl && (
                  <div className="pt-prem-layer" style={{ backgroundImage: `url(${coverUrl})` }} />
                )}
                {heroFilm && <HeroFilm src={heroFilm.src} poster={heroFilm.poster || coverUrl || coverThumbUrl} />}
              </div>
            )}
            <div className="cx-hero-shade" aria-hidden="true" />
            <div className="cx-wrap cx-hero-body">
              {brandLogo?.url && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img className="gal-brandlogo" src={brandLogo.url} alt={brandLogo.name ? `${brandLogo.name} logo` : "Logo"} />
              )}
              <p className="cx-kick pt-accent">{eyebrow}</p>
              <h1 className={"cx-display pt-prem-title gal-title" + titleSize(gallery.title)}>
                {words.slice(0, -1).join(" ")} {words.slice(-1)}
              </h1>
              <p className="pt-prem-meta">
                {mediaCounts(items)}
                {onlineUntil ? ` · ${onlineUntil} · ` : " · yours to keep, forever"}
                {onlineUntil && <a className="terms-how" href="/terms#client-galleries">How this works</a>}
              </p>
              <div className="cx-cta-row">
                <a href="#grid" className="cx-btn cx-btn--light cx-btn--lg">
                  View gallery ↓
                </a>
                {zipUrl && (
                  <a href={zipUrl} className="cx-btn cx-btn--ghost cx-btn--lg">
                    <DownIcon /> Download everything
                  </a>
                )}
                {/* 2026-12-12: one big button back to their own page, beside
                    the Home word in the menu (easy to miss on a phone). */}
                {!isAdmin && (
                  <a href="/portal" className="cx-btn cx-btn--ghost cx-btn--lg">
                    ← Back to my page
                  </a>
                )}
                {/* Brandon only (2026-12-04): "let's just put a button in
                    here first… the button to take us to edit". Clients never
                    see it. */}
                {isAdmin && (
                  <a href={`/portal/admin/gallery/${gallery.id}`} className="cx-btn cx-btn--ghost cx-btn--lg">
                    Edit gallery
                  </a>
                )}
                {/* Brandon only (2026-12-22): from a client's gallery straight
                    to that client's page in Studio. */}
                {isAdmin && gallery.client_id && (
                  <a href={`/portal/admin/clients/${gallery.client_id}`} className="cx-btn cx-btn--ghost cx-btn--lg">
                    Client profile
                  </a>
                )}
              </div>
            </div>
          </header>

          {note && (
            <section className="gal-note cx-wrap" aria-label="A note from Brandon">
              <p className="cx-kick pt-accent">A note from Brandon</p>
              <p className="gal-note-text">{note}</p>
            </section>
          )}

          {hasVideo && <MusicCard href={musicLink} preview={isAdmin} where="gallery" ask={gallery.client_id && !lock ? { galleryId: gallery.id } : null} />}

          {(gallery.share_token || guestLink) && (
            <div className="pt-prem-strip">
              <div className={"cx-wrap pt-prem-strip-in" + (gallery.share_token && guestLink ? " pt-prem-strip-in--two" : "")}>
                {gallery.share_token && <ShareAlbumLink shareToken={gallery.share_token} />}

                {guestLink && (
                  <div className="pt-guest">
                    <p className="cx-kick">From your guests</p>
                    <strong className="pt-guest-title">
                      {guestLink.count === 0
                        ? "Your guests' photos land here"
                        : `${guestLink.count} ${guestLink.count === 1 ? "upload" : "uploads"} from the people who were there`}
                    </strong>
                    <span className="pt-guest-sub">
                      {guestLink.open
                        ? "Anyone with the link can add their phone photos, videos, and a message — no app."
                        : "Uploads have closed, but everything they sent is here."}
                    </span>
                    <div className="pt-guest-actions">
                      <a className="cx-btn cx-btn--ghost cx-btn--sm" href={guestLink.href}>
                        Open guest gallery →
                      </a>
                      {guestLink.open && (
                        <GuestInvite slug={guestLink.slug} title={guestLink.title} className="pt-guest-invite" />
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <section id="grid" className="pt-prem-grid">
            <GalleryDays items={items} title={gallery.title} videoPoster={videoPoster} dayCovers={gallery.design?.covers} layout={layout} lock={lock} musicLink={musicLink} shareToken={gallery.share_token} />
            {children}
          </section>
        </main>
      </div>
      <SiteFooter slim />
    </>
  );
}
