import "../theme/quote.css";
import "../theme/journey.css";
import SiteNav from "../../components/SiteNav";
import SiteFooter from "../../components/SiteFooter";
import { stripeConfigured } from "../../lib/stripe";
import QuoteFlow from "../../components/QuoteFlow";
import BusinessAsk from "../../components/BusinessAsk";

export const metadata = {
  title: "Send an Inquiry",
  description:
    "Tell me what you need: business content, real estate, a wedding, or portraits. A quick inquiry, no obligation.",
};

// The photo behind the title follows what they came for.
const HERO = {
  wedding: { src: "/photos/25-wedding-the-veil-took-flight.jpg", alt: "A bride's veil lifting in the wind as the couple hold each other in a field at dusk", pos: "60% 26%" },
  business: { src: "/photos/41-gym-mid-set-laughter.jpg", alt: "A lifter laughing mid-set at the squat rack, black and white", pos: "50% 40%" },
  family: { src: "/photos/04-senior-portrait-golden-hour.jpg", alt: "A senior portrait — a young woman sitting on steel steps holding a volleyball, backlit by the evening sun", pos: "50% 24%" },
  realestate: { src: "/photos/45-real-estate-land-from-above.jpg", alt: "A wooded property with open fields, photographed from above by drone", pos: "50% 58%" },
  "": { src: "/photos/10-wedding-before-the-guests.jpg", alt: "A barn reception set before the guests arrive, strings of lights overhead, in black and white", pos: "50% 45%" },
};

export default async function QuotePage({ searchParams }) {
  const params = await searchParams;
  // ?for=portraits (and the old ?for=family) → the portrait session.
  const want = params?.for === "portraits" ? "family" : ["real-estate", "realtor", "listing"].includes(params?.for) ? "realestate" : params?.for;
  const category = ["wedding", "business", "family", "realestate"].includes(want) ? want : "";
  const code = String(params?.code || params?.ref || "").trim().toUpperCase().slice(0, 30);
  const pkg = String(params?.pkg || "").replace(/[^a-z0-9-]/gi, "").slice(0, 30);
  const date = String(params?.date || "").replace(/[^\w ,.\/-]/g, "").trim().slice(0, 40);
  const hero = HERO[category];
  const biz = category === "business";
  const flash = biz && String(params?.promo || "") === "flash"; // the Flash Film post → /flash
  // No tiers on the public site (2026-11-29): an old ?plan= link gets the
  // plain inquiry; the plans themselves are in the client's portal.
  const plan = null;

  return (
    <>
      <SiteNav active="quote" cta={null} overHero />

      <main className="cx-page cx-page--hero qt-page">
        <header className="cx-hero qt-hero">
          <div className="cx-hero-media">
            <img src={hero.src} alt={hero.alt} fetchPriority="high" style={{ objectPosition: hero.pos }} />
          </div>
          <div className="cx-hero-shade" />
          <div className="cx-wrap cx-hero-body">
            <p className="cx-kick">{flash ? "Flash Film · free promo day" : plan ? `${plan.name} · monthly plan` : category === "realestate" ? "Real estate · agents & brokers" : "Inquiry"}</p>
            <h1 className="cx-h1 cx-h1--long">{flash ? "Claim your free promo day." : plan ? "Let's start your plan." : category === "realestate" ? "Let's get your listing seen." : "Tell me what you need."}</h1>
            <p className="cx-lede">
              {flash
                ? "You're in the right spot. Yes is already picked below. Tell me about your business and I'll reach out to set up the day."
                : plan
                ? "Three quick questions so I can plan your first month. No obligation until you sign."
                : biz
                ? "More people through the door, more sales: tell me what you're after. Three quick questions and I'll be in touch with options that fit. No obligation."
                : category === "realestate" ? "Photos and video for your listings, and content for you as the agent. Tell me about the property and I'll get right back to you." : "A quick inquiry. Tell me a little about it and I'll get right back to you. No obligation."}
            </p>
            <p className="qt-rely">&ldquo;He made us so comfortable.&rdquo; &mdash; Kaitlyn, Google review</p>
          </div>
        </header>

        <section className="qt-stage">
          <div className="cx-wrap">
            {biz ? <BusinessAsk plan={plan?.id || ""} flash={flash ? "on" : "offer"} /> : <QuoteFlow cinema initialCategory={category} checkout={stripeConfigured} code={code} initialPkg={pkg} initialDate={date} />}
          </div>
        </section>
      </main>

      <SiteFooter slim />
    </>
  );
}
