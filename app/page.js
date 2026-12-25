// The homepage. A dark, film-first page for local businesses.
// Four short sections since 2026-11-30 (Brandon: "way too many words, way too
// many things to look at… at most 4, maybe 5… the objective is to drive
// sales"), in the order someone decides:
//   1 Opening      what this is, who it's for, the two buttons
//   2 The work     three films, one Google review, the locals worked with
//   3 Get started  Brandon + the short form
//   4 Personal     weddings + portraits (the footer's link lands here)
// A "What I do" section (four rows that opened: monthly content, ads,
// projects & events, real estate) sat between 2 and 3 for a few hours;
// Brandon had it removed the same day. It is in git at a6129e2 if wanted back.
// The theme everywhere (Brandon, 2026-11-30): media AND ads, to bring more
// people through the door and make more sales, for a business trying to grow,
// keep its customers coming back, or reach more people. Friend to friend,
// professional work.
// 2026-12-25, Brandon: "make my landing page feel much more cozy, like the 'I
// probably walked in' vibe". Same four sections, same links and films, but it
// now opens on Brandon at the shop door instead of a dark film: barn red, warm
// milk and marigold, soft lettering (app/home-cozy.css sits on top of home.css).
// The moving film from the old opening plays at the top of The work.
// No "chapters", no timecode, no rail. No prices and no tiers on the page:
// every button goes to an inquiry; plans live in the client's portal.
// /business and /personal redirect to /#business and /#personal; /weddings is
// the one deeper page.
import Link from "next/link";
import localFont from "next/font/local";
import "./home.css";
import "./home-cozy.css";
import BrandLogo from "../components/BrandLogo";
import { BrandHomeLink, PortalLoginLink } from "../components/SignedInLinks";
import CinemaMotion from "../components/home/CinemaMotion";
import Player from "../components/home/Player";
import HeroLoop from "../components/home/HeroLoop";
import HomeLead from "../components/home/HomeLead";
import { EMAIL, SOCIAL, CALENDLY, PHONE } from "../lib/site";
import { REVIEWS, GOOGLE_RATING } from "../lib/reviews";
import { videoUrl } from "../lib/media";
import { businessLd } from "../lib/schema";
import { CITIES } from "../lib/cities";

// Only this page uses these two: the soft headline letters and the handwriting.
const caprasimo = localFont({ src: "../lib/fonts/Caprasimo-latin.woff2", weight: "400", variable: "--font-cozy", display: "swap" });
const gochi = localFont({ src: "../lib/fonts/GochiHand-latin.woff2", weight: "400", variable: "--font-hand", display: "swap" });

export const metadata = {
  alternates: { canonical: "/" },
};

const JSON_LD = businessLd({
  url: "https://rothmediaco.com",
  description:
    "Media for local businesses, based in Waverly, NY. Videos and photos shot at your place and posted for you, to bring more people through the door and make more sales. Also event coverage and real estate photos and video, across the Twin Tiers and Finger Lakes: Waverly, Sayre, Athens, Elmira, Corning, Ithaca, Owego, Towanda, and Binghamton. Every project starts with a quick inquiry.",
});

export const revalidate = 3600;

const PHONE_HREF = "tel:+18455494425";
const SMS_HREF = "sms:+18455494425";

// Business + events are quote-first (2026-11-15): no package prices on the
// site. They answer four questions, Brandon sends three options.
const BIZ_QUOTE = "/quote?for=business";
const QUOTE_STEPS = ["Tell me what you need", "We talk it through", "Pick what fits"];

const RE_QUOTE = "/quote?for=realestate";

// Locals worked with (Brandon's list, 2026-11-30; Wetlands Brewery added 2026-12-10). Names only.
const LOCALS = ["Croft Lumber", "FWF Wellness", "Spencer-Van Etten Club", "Wolf Pack Jiu-Jitsu", "Bake Against the Grain", "Wetlands Brewery"];

// Personal on the one page (2026-11-29). Same words as the old /personal page.
const PERSONAL = [
  {
    id: "weddings", name: "Weddings",
    say: "A wedding film or full-day photography. The engagement session is free with your wedding.",
    // photos/24 with the pale blurred strip along its bottom edge cropped off
    img: "/weddings-card.jpg", alt: "A bride and groom standing together in an open field", pos: "50% 62%",
    cta: "Send my inquiry", href: "/quote?for=wedding", more: { text: "See weddings", href: "/weddings" },
  },
  {
    id: "portraits", name: "Portraits",
    say: "Families, seniors, couples and engagements. One hour, 30+ edited photos.",
    img: "/photos/04-senior-portrait-golden-hour.jpg", alt: "A senior portrait in golden-hour light", pos: "50% 30%",
    cta: "Ask about portraits", href: "/quote?for=portraits", more: null,
  },
];

// One review where it sells, not a chapter of them.
const BIZ_REVIEW = REVIEWS.find((r) => /business|promo|content/i.test(r.who)) || REVIEWS[0];

function Arrow() {
  return (
    <svg className="cin-arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function CinemaHome() {
  return (
    <div className={`rm-cinema rm-cozy ${caprasimo.variable} ${gochi.variable}`}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <CinemaMotion />

      {/* ── Header: logo, Get started, Client login. Nothing else (Brandon, 2026-12-23).
          On phones Get started, Text and Call live in the dock at the bottom. ── */}
      <header className="cin-nav">
        <BrandHomeLink className="cin-brand">
          <BrandLogo />
        </BrandHomeLink>
        <nav className="cin-nav-links" aria-label="Main navigation">
          <Link href={BIZ_QUOTE} className="cin-nav-start">Get started</Link>
          <PortalLoginLink className="cin-btn cin-btn--light cin-nav-login" />
        </nav>
        <span className="cin-scrub" aria-hidden="true"><span className="cin-scrub-fill" /></span>
      </header>

      <main>
        {/* ── 1 · Opening: Brandon at the door, what this is, the two buttons ── */}
        <section className="cz-hero" id="top">
          <div className="cz-hero-in">
            <h1>
              <span>Hey, I’m Brandon.</span>{" "}
              <span>I probably walked in.</span>
            </h1>

            {/* The door: his photo in the glass, leaning in to say hi. */}
            <div className="cz-door">
              <div className="cz-door-glass">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/about-brandon.png" alt="Brandon Roth, smiling, leaning in to say hello" fetchPriority="high" />
              </div>
              <span className="cz-sign" aria-hidden="true">Got a minute?</span>
              <span className="cz-door-knob" aria-hidden="true" />
              <span className="cz-door-panel" aria-hidden="true" />
            </div>

            <div className="cz-hero-say">
              <p className="cz-hero-pitch">
                I stop by local shops, say hi, and ask what you’re working on.
                Then I make the videos and photos that bring more people
                through your door. You never touch a camera.
              </p>
              <div className="cz-hero-cta">
                <Link href={BIZ_QUOTE} className="cin-btn cin-btn--light cin-btn--lg">Tell me what you need <Arrow /></Link>
                <a href={CALENDLY} target="_blank" rel="noopener noreferrer" className="cin-btn cin-btn--ghost cin-btn--lg">Book a call</a>
              </div>
              <p className="cz-hero-where">
                Haven’t met yet? I’m in Waverly, NY, and I work with shops, gyms,
                restaurants, builders, makers and real estate agents across
                the Twin Tiers &amp; Finger Lakes.
              </p>
            </div>
          </div>
        </section>

        {/* ── 2 · The work: the moving film, three films, one Google review, the locals ── */}
        <section className="cin-chapter cin-work" id="business">
          <div className="cin-sec-head cz-work-head">
            <div>
              <h2 className="cin-card-title">
                <span className="cin-mask"><span>Your people, your work.</span></span>
                <span className="cin-mask"><span>Not stock footage.</span></span>
              </h2>
              <p className="cz-work-say">Content that converts, not just views. Tap one to watch.</p>
            </div>
            {/* 2026-12-11, Brandon: a moving film, not a still. Silent loop cut
                from the Croft event, the powerlifting club and the Corning
                listing; see components/home/HeroLoop.js. */}
            <div className="cz-loop">
              <HeroLoop src={videoUrl("/home-loop.mp4")} poster="/home-loop-poster.jpg" />
            </div>
          </div>

          <div className="cin-bento">
            <div className="cin-bento-wide cin-rise">
              {/* 2026-12-11: Croft goes first. The page talks to local shops,
                  so a local business leads and the listing follows. */}
              {/* 2026-12-10, Brandon: "the last croft event we shot can replace
                  the last croft video we shot". The Dec 7 contractor event
                  took the Flash Film's slot. */}
              <Player
                src={videoUrl("/reels/croft-lumber-contractor-event.mp4")}
                poster="/reels/croft-lumber-contractor-event-poster.jpg"
                title="Croft Lumber"
                sub="Event film · Contractor night"
              />
              {/* 2026-12-05, Brandon: "I am very proud of my Miller Road Corning
                  (music) video… Let's use that video as a business video." It
                  took the Women's Powerlifting Club slot (that reel has no
                  sound yet). The file name leaves the address out. */}
              <Player
                src={videoUrl("/reels/real-estate-listing-film.mp4")}
                poster="/reels/real-estate-listing-film-poster.jpg"
                title="Real estate listing"
                sub="Home tour with drone · Corning, NY"
              />
            </div>
            <div className="cin-bento-tall cin-rise">
              <Player
                vertical
                src={videoUrl("/reels/bake-against-the-grain.mp4")}
                poster="/reels/bake-against-the-grain-poster.jpg"
                title="Bake Against the Grain"
                sub="Brand film · vertical"
              />
            </div>
            {BIZ_REVIEW && (
              <div className="cin-bento-say cin-rise">
                <blockquote>
                  “{BIZ_REVIEW.quote}”
                  <cite>{BIZ_REVIEW.name} · {BIZ_REVIEW.who} · {GOOGLE_RATING} on Google</cite>
                </blockquote>
              </div>
            )}
          </div>

          {/* Locals worked with: one line that drifts sideways (still for reduced motion). */}
          <div className="cin-locals cin-rise">
            <p className="cin-locals-kick">Neighbors I&apos;ve worked with</p>
            <div className="cin-locals-view">
              <ul className="cin-locals-track">
                {LOCALS.map((n) => <li key={n}>{n}</li>)}
                {LOCALS.map((n) => <li key={`${n}-2`} aria-hidden="true">{n}</li>)}
              </ul>
            </div>
          </div>
        </section>

        {/* ── 3 · Get started: Brandon + the short form ──
            (legacy /#pricing, /#plans, /#quote, /#about and the old "What I do"
            anchors all land here) */}
        <section className="cin-chapter cin-start" id="quote">
          <span id="pricing" className="cin-anchor" aria-hidden="true" />
          <span id="plans" className="cin-anchor" aria-hidden="true" />
          <span id="about" className="cin-anchor" aria-hidden="true" />
          {["services", "monthly", "ads", "events", "realestate"].map((id) => <span key={id} id={id} className="cin-anchor" aria-hidden="true" />)}
          <div className="cin-start-me cin-rise">
            <div className="cin-start-photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/reels/croft-lumber-flash-film-poster.jpg" alt="The painted Croft Lumber Co. wall in Sayre at golden hour" loading="lazy" />
            </div>
            <h2 className="cin-h2">Let’s just talk.</h2>
            <p>
              I keep it family style, friend to friend, and the work is
              professional. I’m local to the Valley, most of my work comes by
              word of mouth, and I’d love to work with you.
            </p>
            <ol className="cz-steps" aria-label="How it works">
              {QUOTE_STEPS.map((t) => <li key={t}>{t}</li>)}
            </ol>
            <p className="cz-signoff">Brandon</p>
            <a href={SMS_HREF} className="cin-link">or text me, {PHONE} <Arrow /></a>
          </div>
          <div className="cin-start-form cin-rise">
            <HomeLead />
          </div>
        </section>

        {/* ── 4 · Personal: weddings + portraits. /personal lands here; /weddings is the one deeper page. ── */}
        <section className="cin-chapter cin-pers" id="personal">
          <div className="cin-sec-head">
            <h2 className="cin-card-title">
              <span className="cin-mask"><span>Weddings &amp; portraits, too.</span></span>
            </h2>
          </div>
          <div className="cin-pers-grid">
            {PERSONAL.map((d) => (
              <article key={d.id} id={d.id} className="cin-pers-card cin-rise">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={d.img} alt={d.alt} loading="lazy" style={{ objectPosition: d.pos }} />
                <div className="cin-pers-body">
                  <h3>{d.name}</h3>
                  <p>{d.say}</p>
                  <div className="cin-pers-act">
                    <Link href={d.href} className="cin-btn cin-btn--light">{d.cta} <Arrow /></Link>
                    {d.more && <Link href={d.more.href} className="cin-link">{d.more.text} <Arrow /></Link>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* ── Slim footer: the towns worked in (plain words; the town pages are retired), how to reach Brandon, the small links ── */}
      <footer className="cin-footer">
        <div className="cin-foot">
          <p className="cin-foot-towns">
            <span>On location</span>
            {CITIES.map((c) => c.name).join(" · ")}
          </p>
          <p className="cin-foot-reach">
            <a href={PHONE_HREF}>{PHONE}</a>
            <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          </p>
        </div>
        <div className="cin-footer-row">
          <Link href="/" className="cin-brand" aria-label="Roth Media — home"><BrandLogo show="word" /></Link>
          {SOCIAL.map((s) => <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>)}
          <a href="#business">Business</a>
          <a href="#personal">Weddings &amp; portraits</a>
          <Link href={RE_QUOTE}>Real estate</Link>
          <Link href="/portal">Client login</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <span>© {new Date().getFullYear()} Roth Media · Waverly, NY</span>
        </div>
      </footer>

      {/* Phone dock: business quote / text / call, always reachable, sits below the content */}
      <div className="cin-dock">
        <Link href={BIZ_QUOTE} className="cin-dock-main">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          Get started
        </Link>
        <a href={SMS_HREF} aria-label="Text Brandon">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          Text
        </a>
        <a href={PHONE_HREF}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 3h4l1.5 5-2.5 1.5a12 12 0 0 0 5.5 5.5L16 12.5l5 1.5v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          Call
        </a>
      </div>
    </div>
  );
}
