import "../theme/misc.css";
import SiteNav from "../../components/SiteNav";
import SiteFooter from "../../components/SiteFooter";
import BookChoice from "../../components/BookChoice";
import { PHONE } from "../../lib/site";

export const metadata = { title: "Book", description: "Book a project or event with Roth Media, or pick a time for a 30-minute call with Brandon." };

// ?for=call or ?for=project opens that choice straight away.
export default async function BookPage({ searchParams }) {
  const sp = await searchParams;
  return (
    <>
      <SiteNav cta={{ href: `sms:+1${PHONE.replace(/\D/g, "")}`, label: `Text ${PHONE}` }} />
      <main className="cx-page cx-page--hero mx-page mx-intake">
        <header className="cx-hero cx-hero--plain mx-intake-head">
          <div className="cx-wrap cx-wrap--narrow cx-hero-body">
            <p className="cx-kick">Book</p>
            <h1 className="cx-h1">What can I put on the calendar?</h1>
            <p className="cx-lede">Know what you need? Book the project. Want to talk first? Book a call.</p>
          </div>
        </header>
        <section className="cx-section cx-section--tight">
          <div className="cx-wrap cx-wrap--narrow">
            <BookChoice start={String(sp?.for || "")} />
          </div>
        </section>
      </main>
      <SiteFooter slim />
    </>
  );
}
