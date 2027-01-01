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
// 2026-12-25, Brandon: the words should feel like "I probably walked in", a
// local who stopped by. The look stays this sleek and dark, only warmer; a barn
// red and cream version was tried the same day and he turned it down.
// 2026-12-29, Brandon: cozy, but the page must also say what this is: a
// marketing agency, a one-stop shop for local businesses that want content
// that feels like them and brings consistent sales and leads.
// No "chapters", no timecode, no rail. No prices and no tiers on the page:
// every button goes to an inquiry; plans live in the client's portal.
// /business and /personal redirect to /#business and /#personal; /weddings is
// the one deeper page.
import Link from "next/link";
import "./home.css";
import BrandLogo from "../components/BrandLogo";
import { BrandHomeLink, PortalLoginLink } from "../components/SignedInLinks";
import CinemaMotion from "../components/home/CinemaMotion";
import Player from "../components/home/Player";
import WarmLight from "../components/home/WarmLight";
import HeroLoop from "../components/home/HeroLoop";
import LocalsLine from "../components/home/LocalsLine";
import HomeLead from "../components/home/HomeLead";
import { EMAIL, SOCIAL, CALENDLY, PHONE } from "../lib/site";
import { REVIEWS, GOOGLE_RATING } from "../lib/reviews";
import { videoUrl } from "../lib/media";
import { businessLd } from "../lib/schema";
import { CITIES } from "../lib/cities";

export const metadata = {
  alternates: { canonical: "/" },
};

const JSON_LD = businessLd({
  url: "https://rothmediaco.com",
  description:
    "A one-stop marketing agency for local businesses, based in Waverly, NY. Videos and photos shot at your place and posted for you, plus websites and ads, to bring more people through the door and make more sales. Also event coverage and real estate photos and video, across the Twin Tiers and Finger Lakes: Waverly, Sayre, Athens, Elmira, Corning, Ithaca, Owego, Towanda, and Binghamton. Every project starts with a quick inquiry.",
});

export const revalidate = 3600;

const PHONE_HREF = "tel:+18455494425";
const SMS_HREF = "sms:+18455494425";

// Business + events are quote-first (2026-11-15): no package prices on the
// site. They answer four questions, Brandon sends three options.
const BIZ_QUOTE = "/quote?for=business";
const QUOTE_STEPS = [
  { n: "01", title: "Tell me what you need", say: "Three quick questions: what you're trying to do, where it'll show up, and how often." },
  { n: "02", title: "We talk it through", say: "I read it and get back to you about what fits your business." },
  { n: "03", title: "Pick what fits", say: "Your options show up in your client portal. Pick one, sign and pay there." },
];

const RE_QUOTE = "/quote?for=realestate";

// Locals worked with (Brandon's list, 2026-11-30; Wetlands Brewery added 2026-12-10). Names only.
const LOCALS = ["Croft Lumber", "FWF Wellness", "Spencer-Van Etten Club", "Wolf Pack Jiu-Jitsu", "Bake Against the Grain", "Wetlands Brewery"];

// Personal on the one page (2026-11-29). Same words as the old /personal page.
const PERSONAL = [
  {
    id: "weddings", name: "Weddings",
    say: "A wedding film or full-day photography. The engagement session is free with your wedding.",
    img: "/photos/24-wedding-a-world-of-their-own.jpg", alt: "A bride and groom standing together in an open field", pos: "50% 62%",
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
    <div className="rm-cinema">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <CinemaMotion />
      <WarmLight />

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

      <main id="main">
        {/* ── 1 · Opening: what this is, who it's for, the two buttons ── */}
        <section className="cin-hero" id="top">
          <div className="cin-hero-media">
            {/* 2026-12-11, Brandon: a moving film here instead of the still gym
                photo (/photos/41-gym-mid-set-laughter.jpg). Silent loop cut
                from the Croft event, the powerlifting club and the Corning
                listing; see components/home/HeroLoop.js. */}
            {/* #t=0.2 starts past the film's damaged first frame (blue-green blocks) */}
            <HeroLoop src={`${videoUrl("/home-loop.mp4")}#t=0.2`} poster="/home-loop-poster.jpg" />
          </div>
          <div className="cin-hero-shade" aria-hidden="true" />

          <div className="cin-hero-grid">
            <div className="cin-hero-title">
              {/* 2026-12-05, Brandon: take "and ads" off the line above the headline too. */}
              {/* 2026-12-29, Brandon: say plainly that this is a marketing agency, a one-stop shop for local businesses. */}
              <p className="cin-kick">One-stop marketing agency · Twin Tiers</p>
              <h1>
                <span className="cin-mask"><span>Hey, I’m Brandon.</span></span>
                <span className="cin-mask"><span>I probably walked in.</span></span>
              </h1>
              <p className="cin-hero-pitch">
                {/* 2026-12-05, Brandon: "I make the content. Make sure you never touch the camera. I don't really like the ads part." */}
                {/* 2026-12-29, Brandon (from his friend Brady's read of the business): a
                    marketing agency that actually comes and films, so the content
                    feels like the business and brings steady sales and leads. */}
                Roth Media is a one-stop marketing agency for local businesses.
                Most agencies just run ads. I show up and film it myself, so
                your content feels like you and keeps sales and leads coming
                in. You never touch a camera.
              </p>
              <div className="cin-hero-cta">
                <Link href={BIZ_QUOTE} className="cin-btn cin-btn--light cin-btn--lg">Tell me what you need <Arrow /></Link>
                <a href={CALENDLY} target="_blank" rel="noopener noreferrer" className="cin-btn cin-btn--ghost cin-btn--lg">Book a call</a>
              </div>
              <p className="cin-hero-where">
                Haven’t met yet? I’m in Waverly, NY, and I work with shops, gyms,
                restaurants, builders, makers and real estate agents across the{" "}
                <strong>Twin Tiers &amp; Finger Lakes</strong>.
              </p>
            </div>
            {/* Watch + how it works: the ad on the left, the three steps beside it. */}
            {/* 2026-12-05, Brandon: "We have to get rid of this video here as well."
                The 30-second talking ad (/reels/roth-ad.mp4) is off the homepage;
                the box is just the three steps. The ad landing page /go/business
                still plays it. */}
            <div className="cin-hero-offer cin-hero-offer--solo">
              <div className="cin-hero-how">
                <div className="cin-hero-host">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/card-avatar.jpg" alt="Brandon Roth, smiling" width="84" height="84" />
                  <p><strong>Good to meet you.</strong><span>Brandon Roth, Waverly, NY</span></p>
                </div>
                <p className="cin-lead-kick">How it works</p>
                <ol className="cin-hero-steps">
                  {QUOTE_STEPS.map((st) => (
                    <li key={st.n}>
                      <span aria-hidden="true">{st.n}</span>
                      <strong>{st.title}</strong>
                      {/* 2026-12-11: titles only. The sentence under each step
                          (st.say) is off the page: fewer words up top. */}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* ── 2 · The work: three films, one Google review, the locals ── */}
        <section className="cin-chapter cin-work" id="business">
          <div className="cin-sec-head">
            <p className="cin-kick cin-rise">The work · tap to play</p>
            <h2 className="cin-card-title">
              <span className="cin-mask"><span>Your people, your work.</span></span>
              <span className="cin-mask"><span>Not stock footage.</span></span>
            </h2>
            {/* 2026-12-29: the one-stop line. What a business can hand over, in one breath. */}
            <p className="cin-onestop cin-rise">
              <strong>One stop.</strong> Video, photos, your website, posting and ads, all from the guy who walked in.
            </p>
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
                captions="/captions/croft-lumber-contractor-event.vtt"
                about="A racetrack from above, a Croft Lumber cap, and a ballroom full of contractors at vendor tables. Ty Croft and a vendor each talk to the camera. Captions available."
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
                about="Music only, no talking. A drone circles a country home with outbuildings, then the camera moves through the white kitchen, bathroom, bedrooms, a finished lower level and a living room before rising back over the property."
              />
            </div>
            <div className="cin-bento-tall cin-rise">
              <Player
                vertical
                src={videoUrl("/reels/bake-against-the-grain.mp4")}
                poster="/reels/bake-against-the-grain-poster.jpg"
                title="Bake Against the Grain"
                sub="Brand film · vertical"
                captions="/captions/bake-against-the-grain.vtt"
                about="The owner of a gluten-free bakery talks to the camera about a giveaway and holds up the prizes, between close-ups of cookies being made and baked. Captions available."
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
          <LocalsLine names={LOCALS} />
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
              <img src="/about-brandon.png" alt="Brandon Roth" loading="lazy" />
            </div>
            <h2 className="cin-h2">Let’s just talk.</h2>
            <p>
              I keep it family style, friend to friend, and the work is
              professional. I’ll guide you when you need it, and we keep it
              easy and relaxed.
            </p>
            <p>Most of my work comes by word of mouth. I’m local to the Valley, and I’d love to work with you.</p>
            <a href={SMS_HREF} className="cin-link">or text {PHONE} <Arrow /></a>
          </div>
          <div className="cin-start-form cin-rise">
            <HomeLead />
          </div>
        </section>

        {/* ── 4 · Personal: weddings + portraits. /personal lands here; /weddings is the one deeper page. ── */}
        <section className="cin-chapter cin-pers" id="personal">
          <div className="cin-sec-head">
            <p className="cin-kick cin-rise">Personal · Twin Tiers</p>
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
          <Link href="/accessibility">Accessibility</Link>
          <span>© {new Date().getFullYear()} Roth Media · Waverly, NY</span>
        </div>
      </footer>

      {/* Phone dock: business quote / text / call, always reachable, sits below the content */}
      <nav className="cin-dock" aria-label="Get in touch">
        <Link href={BIZ_QUOTE} className="cin-dock-main">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          Get started
        </Link>
        <a href={SMS_HREF}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          Text
        </a>
        <a href={PHONE_HREF}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 3h4l1.5 5-2.5 1.5a12 12 0 0 0 5.5 5.5L16 12.5l5 1.5v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          Call
        </a>
      </nav>
    </div>
  );
}
