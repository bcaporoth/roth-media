import LegalPage from "../../components/LegalPage";
import { EMAIL } from "../../lib/site";

export const metadata = {
  title: "Accessibility",
  description: "How Roth Media works to make this site usable for everyone, and how to reach Brandon if something gets in your way.",
  alternates: { canonical: "/accessibility" },
};

export default function AccessibilityPage() {
  return (
    <LegalPage kick="Accessibility" title="This site should work for everyone." updated="December 27, 2026">
      <h2>What I&apos;m aiming for</h2>
      <p>I want you to be able to use this site whether you see it, hear it, or get around it with a keyboard. The goal is the Web Content Accessibility Guidelines (WCAG) 2.1, level AA.</p>

      <h2>What&apos;s in place</h2>
      <ul>
        <li>Pages are labeled for screen readers, with a &quot;Skip to main content&quot; link first.</li>
        <li>Menus, forms, films and photo galleries work with a keyboard.</li>
        <li>You can zoom in on every page, on a phone too.</li>
        <li>Moving backgrounds have a pause button, and stay still if your device asks for less motion.</li>
        <li>Films with talking on the homepage have captions.</li>
      </ul>

      <h2>What isn&apos;t perfect yet</h2>
      <ul>
        <li>Photos in client galleries are numbered, not described one by one.</li>
        <li>Films in client galleries may not have captions. Ask and I&apos;ll send you what is said.</li>
        <li>Films don&apos;t have a spoken description track. The ones on this site have a short written description for screen readers.</li>
        <li>The calendar for booking a call is run by Calendly. If it gives you trouble, text or call me and we&apos;ll pick a time.</li>
      </ul>

      <h2>Something in your way?</h2>
      <p>Tell me and I&apos;ll fix it or get you what you need another way. Email <a href={`mailto:${EMAIL}`}>{EMAIL}</a>, or call or text <a href="tel:+18455494425">845-549-4425</a>.</p>
    </LegalPage>
  );
}
