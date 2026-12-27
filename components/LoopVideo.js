"use client";

// A silent clip that loops by itself on the ad pages, with a pause button.
// Asking your device for less motion leaves the poster still.
import { useEffect, useRef, useState } from "react";
import MotionButton from "./MotionButton";

export default function LoopVideo({ src, poster, label, className = "", wrapClass = "" }) {
  const ref = useRef(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (v && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { v.removeAttribute("autoplay"); v.pause(); }
  }, []);
  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (paused) v.play().catch(() => {});
    else v.pause();
    setPaused(!paused);
  }
  return (
    <div className={`loop-video ${wrapClass}`}>
      <video ref={ref} className={className} src={src} poster={poster} autoPlay muted loop playsInline aria-label={label} />
      <MotionButton paused={paused} onToggle={toggle} what="video" className="motion-btn--corner" />
    </div>
  );
}
