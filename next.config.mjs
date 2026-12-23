const nextConfig = {
  // /card/image reads the logo PNGs off disk (2026-11-30); make sure they ship with that function.
  // The invoice and agreement PDFs (lib/paper-pdf.js) read the wordmark and the font the same way.
  outputFileTracingIncludes: { "/card/image": ["./public/brand/*.png"], ...Object.fromEntries(["/sign/*/pdf", "/api/paper", "/api/admin/paper"].map((r) => [r, ["./public/brand/wordmark-on-light.png", "./lib/fonts/*.ttf"]])) },
  async redirects() {
    return [
      // Inquiry-only site (2026-11-28): real estate shortcuts, and the price-led pages parked.
      { source: "/real-estate", destination: "/quote?for=realestate", permanent: false },
      { source: "/realestate", destination: "/quote?for=realestate", permanent: false },
      { source: "/weddings/open-dates", destination: "/quote?for=wedding", permanent: false },
      { source: "/classic", destination: "/", permanent: false },
      { source: "/v2", destination: "/", permanent: false },
      // Cut on 2026-12-22: the reel day giveaway, gift cards, partner pages and the client Shop. Old links land somewhere real.
      { source: "/promo", destination: "/quote", permanent: false },
      { source: "/gift/:path*", destination: "/quote", permanent: false },
      { source: "/partner/:path*", destination: "/", permanent: false },
      { source: "/portal/shop", destination: "/portal", permanent: false },
      // The nine town pages are retired (2026-11-30, Brandon: "this page shouldn't
      // technically exist"): /elmira-ny-videographer and the rest go to the homepage.
      { source: "/:town([a-z-]+-(?:ny|pa)-videographer)", destination: "/", permanent: false },
      // One page (2026-11-29): Business and Personal are sections of the homepage now.
      { source: "/business", destination: "/#business", permanent: false },
      { source: "/personal", destination: "/#personal", permanent: false },
      // Old price-led sales page, parked with the prices (2026-11-29).
      { source: "/lab/:path*", destination: "/", permanent: false },
      // The Flash Film Facebook post → the free promo day, yes already picked.
      { source: "/flash", destination: "/quote?for=business&promo=flash", permanent: false },
      { source: "/flashfilm", destination: "/quote?for=business&promo=flash", permanent: false },
      {
        source: "/video",
        destination: "/",
        permanent: true,
      },
      {
        source: "/photo",
        destination: "/",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
