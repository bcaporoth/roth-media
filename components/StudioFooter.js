import BrandLogo from "./BrandLogo";

export default function StudioFooter() {
  return (
    <footer className="rm-footer">
      <div className="foot-inner">
        <div className="brand">
          <BrandLogo show="word" height={24} />
        </div>
        <span>© {new Date().getFullYear()} Roth Media</span>
      </div>
    </footer>
  );
}
