// The "Clear my video" card (lib/music-link.js): the client's Epidemic Sound
// invite link with three short steps. It shows on the portal home, at the top
// of any gallery with a film (signed in AND on the share link, 2026-12-11:
// "placed suuuuper intuitively for nichol and my clients"), and as a small
// link under a film's Save button (PortalGallery).
// No invite link on file (2026-12-13): the card still shows for a client with
// a film. `ask` says who they are ({ token } / { galleryId } / {}), and the
// button sends the link of their post to Brandon instead (MusicAsk).
import "../app/theme/portal.css";
import MusicAsk from "./MusicAsk";

export default function MusicCard({ href, preview, where = "home", ask = null }) {
  if (!href && !ask) return null;
  if (!href) {
    return (
      <section className={"cx-wrap pt-pay pt-music pt-music--ask" + (where === "gallery" ? " pt-music--gal" : "")} aria-label="Clear the music in your video">
        <ul className="pt-pay-list">
          <li className="pt-pay-card">
            <div className="pt-pay-main">
              <span className="pt-pay-kick">Posting a video?</span>
              <strong className="pt-pay-title">Clear the music so it is not flagged</strong>
              <ol className="pt-music-steps">
                <li>Post it</li>
                <li>Copy the post&apos;s link</li>
                <li>Paste it here and send</li>
              </ol>
              <span className="pt-pay-detail">Once for every post. Facebook, YouTube and Instagram each have their own link.</span>
            </div>
            <MusicAsk ask={ask} preview={Boolean(preview)} />
          </li>
        </ul>
      </section>
    );
  }
  return (
    <section className={"cx-wrap pt-pay pt-music" + (where === "gallery" ? " pt-music--gal" : "")} aria-label="Clear the music in your video">
      <ul className="pt-pay-list">
        <li className="pt-pay-card">
          <div className="pt-pay-main">
            <span className="pt-pay-kick">Posting a video?</span>
            <strong className="pt-pay-title">Clear the music so it is not flagged</strong>
            <ol className="pt-music-steps">
              <li>Post it</li>
              <li>Copy the post&apos;s link</li>
              <li>Tap the button and paste</li>
            </ol>
            <span className="pt-pay-detail">Once for every post. Facebook, YouTube and Instagram each have their own link.</span>
          </div>
          {preview
            ? <span className="pt-pay-go" aria-disabled="true">Clear my video</span>
            : <a className="pt-pay-go" href={href} target="_blank" rel="noopener noreferrer">Clear my video</a>}
        </li>
      </ul>
    </section>
  );
}
