// The "View your website" card (lib/website-link.js, 2026-12-14): the site
// Brandon built for them in The Local Spot, one tap away on their portal
// home. Shows only once Brandon has pasted the address on their page. Next to
// it, "Request a change" (components/WebsiteAsk.js, 2026-12-25).
import "../app/theme/portal.css";
import WebsiteAsk from "./WebsiteAsk";
import { websiteLabel } from "../lib/website-link";

export default function WebsiteCard({ href, preview, requests = [] }) {
  if (!href) return null;
  return (
    <section className="cx-wrap pt-pay pt-music pt-site" aria-label="Your website">
      <ul className="pt-pay-list">
        <li className="pt-pay-card">
          <div className="pt-pay-main">
            <span className="pt-pay-kick">Your website</span>
            <strong className="pt-pay-title">Your site is live. Take a look.</strong>
            <span className="pt-pay-detail pt-site-url">{websiteLabel(href)}</span>
          </div>
          <WebsiteAsk requests={requests} preview={Boolean(preview)}>
            {preview
              ? <span className="pt-pay-go" aria-disabled="true">View your website</span>
              : <a className="pt-pay-go" href={href} target="_blank" rel="noopener noreferrer">View your website</a>}
          </WebsiteAsk>
        </li>
      </ul>
    </section>
  );
}
