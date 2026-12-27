// The Studio is Brandon's own tool and keeps its fixed phone layout: pinch-zoom
// made it choppy. Every page a visitor or client sees can be zoomed (app/layout.js).
export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function StudioLayout({ children }) {
  return children;
}
