// The homepage. A dark, film-first page for local businesses.
// Five short sections since 2026-11-30 (Brandon: "way too many words, way too
// many things to look at… at most 4, maybe 5… the objective is to drive
// sales"), in the order someone decides:
//   1 Opening      what this is, who it's for, the two buttons
//   2 The work     three films, one Google review, the locals worked with
//   3 What I do    four rows that open (monthly content, ads, projects, real estate)
//   4 Get started  Brandon + the short form
//   5 Personal     weddings + portraits (the nav's Personal lands here)
// The theme everywhere (Brandon, 2026-11-30): media AND ads, to bring more
// people through the door and make more sales, for a business trying to grow,
// keep its customers coming back, or reach more people. Friend to friend,
// professional work.
// No "chapters", no timecode, no rail. No prices and no tiers on the page:
// every button goes to an inquiry; plans live in the client's portal.
// /business and /personal redirect to /#business and /#personal; /weddings is
// the one deeper page.
import Link from "next/link";
import "./home.css";
import BrandLogo from "../components/BrandLogo";
import CinemaMotion from "../components/home/CinemaMotion";
import Player from "../components/home/Player";
import HomeLead from "../components/home/HomeLead";
import { EMAIL, SOCIAL, CALENDLY, PHONE, OWNER_NAME } from "../lib/site";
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
    "Media and ads for local businesses, based in Waverly, NY. Videos and photos shot at your place, posted for you and pushed out with Facebook and Instagram ads, to bring more people through the door and make more sales. Also event coverage and real estate photos and video, across the Twin Tiers and Finger Lakes: Waverly, Sayre, Athens, Elmira, Corning, Ithaca, Owego, Towanda, and Binghamton. Every project starts with a quick inquiry.",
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

// What I do: four rows that open (2026-11-30). No numbers, no button on each
// row; one button under them all opens the inquiry, where they pick what it's
// for. `more` is the page's old chapter copy, trimmed. The ids keep old links
// (/#ads, /#events, /#realestate) landing on the right row.
const DOORS = [
  { id: "monthly", name: "Monthly content", sub: "Videos and photos made to bring people in, filmed and posted for you", label: "Every month",
    more: ["We start by talking, not filming. Nobody has to perform. You do what you’d normally do at work and I film it.", "One Content Day, a month of posts, shot at your place. Delivered within two weeks, sized to post."] },
  { id: "ads", name: "Ads", sub: "Facebook & Instagram ads I run for you, aimed at sales, not just views", label: "Gets it seen",
    more: ["Your ads get your content seen by people around your business, not just the ones who already follow you.", "Every ad ends with one clear next step: call, book, order or walk in. We look at your reach, engagement and sales, then make more of what’s working.", "Only if you want them. You pay Facebook for the ad budget directly. My fee covers making and running the ads."] },
  { id: "events", name: "Projects & events", sub: "Events and one-off videos, quoted to fit", label: "Custom quote",
    more: ["Some events need one camera. Some need three, plus extra lights and mics. Your quote shows exactly what’s in each option.", "I’m insured."] },
  { id: "realestate", name: "Real estate", sub: "Listing photos and video for agents", label: "Agents & brokers",
    more: ["Photos and video for your listings, and content for you as the agent.", "Listing photos · listing video · reels · headshots."] },
];

// Locals worked with (Brandon's list, 2026-11-30). Names only.
const LOCALS = ["Croft Lumber", "FWF Wellness", "Spencer-Van Etten Club", "Wolf Pack Jiu-Jitsu", "Bake Against the Grain"];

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

function ArrowDown() {
  return (
    <svg className="cin-arrow-down" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path d="M12 4v15M6 13l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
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

      {/* ── One nav, always on a dark plate, the button always there ── */}
      <header className="cin-nav">
        <Link href="/" className="cin-brand" aria-label="Roth Media — home">
          <BrandLogo />
        </Link>
        <nav className="cin-nav-links" aria-label="Main navigation">
          <a href="#business">Business</a>
          <a href="#personal">Personal</a>
          <a href={PHONE_HREF} className="cin-nav-phone">{PHONE}</a>
          <Link href="/portal" className="cin-nav-login">Client login</Link>
        </nav>
        <Link href={BIZ_QUOTE} className="cin-btn cin-btn--light cin-nav-quote">Get started</Link>
        <details className="cin-menu">
          <summary aria-label="Menu"><span aria-hidden="true" /><span aria-hidden="true" /></summary>
          <nav className="cin-menu-panel" aria-label="Menu">
            <Link href={BIZ_QUOTE}>Get started <em>3 quick questions</em></Link>
            <a href="#business">The work <em>tap to play</em></a>
            <a href="#services">What I do <em>content, ads, projects</em></a>
            <Link href={RE_QUOTE}>Real estate <em>agents &amp; listings</em></Link>
            <a href="#personal">Personal <em>weddings &amp; portraits</em></a>
            <a href={SMS_HREF}>Text Brandon <em>{PHONE}</em></a>
            <a href={PHONE_HREF}>Call <em>{PHONE}</em></a>
            <Link href="/portal" className="cin-menu-login">Client login</Link>
          </nav>
        </details>
        <span className="cin-scrub" aria-hidden="true"><span className="cin-scrub-fill" /></span>
      </header>

      <main>
        {/* ── 1 · Opening: what this is, who it's for, the two buttons ── */}
        <section className="cin-hero" id="top">
          <div className="cin-hero-media">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/41-gym-mid-set-laughter.jpg" alt="A lifter laughing mid-set at the squat rack, black and white" fetchPriority="high" className="cin-hero-img--biz" />
          </div>
          <div className="cin-hero-shade" aria-hidden="true" />

          <div className="cin-hero-grid">
            <div className="cin-hero-title">
              <p className="cin-kick">Media and ads for local businesses · Twin Tiers</p>
              <h1>
                <span className="cin-mask"><span>Content that converts.</span></span>
                <span className="cin-mask"><span>Not just views.</span></span>
              </h1>
              <p className="cin-hero-pitch">
                <strong>More people through the door. More sales.</strong>{" "}
                Trying to grow, keep your customers coming back, or reach more
                people nearby? I make the videos and photos, then push them out
                with ads. You never touch a camera.
              </p>
              <div className="cin-hero-cta">
                <Link href={BIZ_QUOTE} className="cin-btn cin-btn--light cin-btn--lg">Tell me what you need <Arrow /></Link>
                <a href={CALENDLY} target="_blank" rel="noopener noreferrer" className="cin-btn cin-btn--ghost cin-btn--lg">Book a 15-min call</a>
              </div>
              <p className="cin-hero-where">
                {OWNER_NAME}, Waverly NY — shops, gyms, restaurants, builders and makers across the{" "}
                <strong>Twin Tiers &amp; Finger Lakes</strong>.
              </p>
            </div>
            {/* Watch + how it works: the ad on the left, the three steps beside it. */}
            <div className="cin-hero-offer">
              {/* The ad — the same 30 seconds people see on Facebook, so the page picks up where the ad left off. */}
              <div className="cin-hero-ad cin-rise">
                <video src="/reels/roth-ad.mp4" poster="/reels/roth-ad-poster.jpg" autoPlay muted loop playsInline controls preload="metadata" aria-label="Brandon, 30 seconds: one shoot, a month of posts" />
                <span className="cin-hero-ad-tag">30 sec · tap for sound</span>
              </div>
              <div className="cin-hero-how">
                <p className="cin-lead-kick">How it works</p>
                <ol className="cin-hero-steps">
                  {QUOTE_STEPS.map((st) => (
                    <li key={st.n}>
                      <span aria-hidden="true">{st.n}</span>
                      <strong>{st.title}</strong>
                      <p>{st.say}</p>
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
          </div>

          <div className="cin-bento">
            <div className="cin-bento-wide cin-rise">
              <Player
                src={videoUrl("/reels/croft-lumber-flash-film.mp4")}
                poster="/reels/croft-lumber-flash-film-poster.jpg"
                title="Croft Lumber"
                sub="Flash Film · Sayre, PA"
              />
              <Player
                src={videoUrl("/reels/womens-powerlifting-club.mp4")}
                poster="/reels/womens-powerlifting-club-poster.jpg"
                title="Women’s Powerlifting Club"
                sub="Gym promo"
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
            <p className="cin-locals-kick">Locals I&apos;ve worked with</p>
            <div className="cin-locals-view">
              <ul className="cin-locals-track">
                {LOCALS.map((n) => <li key={n}>{n}</li>)}
                {LOCALS.map((n) => <li key={`${n}-2`} aria-hidden="true">{n}</li>)}
              </ul>
            </div>
          </div>
        </section>

        {/* ── 3 · What I do: four rows that open, one button ── */}
        <section className="cin-chapter cin-services" id="services">
          <div className="cin-sec-head">
            <p className="cin-kick cin-rise">Tap one to see more</p>
            <h2 className="cin-card-title">
              <span className="cin-mask"><span>What I do.</span></span>
            </h2>
          </div>
          <div className="cin-doors cin-rise">
            {DOORS.map((d) => (
              <details key={d.id} id={d.id} name="what-i-do" className="cin-door-item">
                <summary className="cin-door">
                  <strong>{d.name}</strong>
                  <span className="cin-door-sub">{d.sub}</span>
                  <span className="cin-door-tag">{d.label}</span>
                  <ArrowDown />
                </summary>
                <div className="cin-door-more">
                  {d.more.map((m) => <p key={m}>{m}</p>)}
                </div>
              </details>
            ))}
            <div className="cin-doors-go">
              <p>One short form covers all four. No obligation.</p>
              <Link href="/quote" className="cin-btn cin-btn--light cin-btn--lg">Tell me what you need <Arrow /></Link>
            </div>
          </div>
        </section>

        {/* ── 4 · Get started: Brandon + the short form ──
            (legacy /#pricing, /#plans, /#quote and /#about all land here) */}
        <section className="cin-chapter cin-start" id="quote">
          <span id="pricing" className="cin-anchor" aria-hidden="true" />
          <span id="plans" className="cin-anchor" aria-hidden="true" />
          <span id="about" className="cin-anchor" aria-hidden="true" />
          <div className="cin-start-me cin-rise">
            <div className="cin-start-photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/about-brandon.png" alt="Brandon Roth" loading="lazy" />
            </div>
            <h2 className="cin-h2">Hi, I’m Brandon.</h2>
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

        {/* ── 5 · Personal: weddings + portraits. /personal lands here; /weddings is the one deeper page. ── */}
        <section className="cin-chapter cin-pers" id="personal">
          <div className="cin-sec-head">
            <p className="cin-kick cin-rise">Personal · Twin Tiers</p>
            <h2 className="cin-card-title">
              <span className="cin-mask"><span>Weddings &amp; portraits.</span></span>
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
          <Link href="/" className="cin-brand" aria-label="Roth Media — home"><BrandLogo /></Link>
          {SOCIAL.map((s) => <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>)}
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
