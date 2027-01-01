"use client";
// The moving picture behind the homepage headline (2026-12-11, Brandon:
// "build 1" = a silent loop of his best clips instead of the still gym photo).
// Seven short shots: Croft Lumber contractor night, the Women's Powerlifting
// Club, the Corning listing. No sound in the file. The first frame is the
// poster, so the page paints at once and the film takes over when it can play.
// People who ask their device for less motion get the still frame only.
import { useEffect, useRef, useState } from "react";
import MotionButton from "../MotionButton";

export default function HeroLoop({ src, poster }) {
  const ref = useRef(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      v.pause();
      v.removeAttribute("autoplay");
      return;
    }
    // Some phones ignore the autoPlay attribute until asked in script.
    v.muted = true;
    const go = () => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
    go();
    // Loops by hand: the file's very first frame is damaged (blue-green blocks),
    // so each round starts just past it.
    const again = () => { v.currentTime = 0.2; go(); };
    v.addEventListener("ended", again);
    return () => v.removeEventListener("ended", again);
  }, []);
  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (paused) v.play().catch(() => {});
    else v.pause();
    window.dispatchEvent(new CustomEvent("rm-motion", { detail: !paused })); // the waves stop too (WarmLight.js)
    setPaused(!paused);
  }
  return (
    <>
    <video
      ref={ref}
      className="cin-hero-vid"
      src={src}
      poster={poster}
      autoPlay
      muted
      playsInline
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
      disablePictureInPicture
    />
    <MotionButton paused={paused} onToggle={toggle} what="moving background" className="motion-btn--film" />
    </>
  );
}
