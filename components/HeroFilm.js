"use client";

import { useEffect, useRef, useState } from "react";
import MotionButton from "./MotionButton";

// A gallery's header film (2026-11-28, Look tab → "What plays at the top?").
// A few silent seconds of the film loop behind the title, starting a little
// way in (openings are often black titles). The cover photo stays painted
// underneath and only fades out once the film is really playing, so a slow
// phone or a blocked autoplay still shows the photo. Reduced-motion users
// get the photo only. The client watches the whole film in the grid below.
const LOOP_SECONDS = 14;

export default function HeroFilm({ src, poster = null, className = "" }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true; // iOS only autoplays a video that is muted as a property
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let start = 0;
    const onMeta = () => {
      const d = Number.isFinite(v.duration) ? v.duration : 0;
      start = d > 40 ? Math.min(d * 0.15, 30) : 0;
      try {
        if (start) v.currentTime = start;
      } catch {}
      v.play().catch(() => {});
    };
    const onTime = () => {
      if (v.currentTime > start + LOOP_SECONDS) v.currentTime = start;
    };
    const onPlaying = () => setPlaying(true);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("playing", onPlaying);
    if (v.readyState >= 1) onMeta();
    return () => {
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("playing", onPlaying);
    };
  }, [src]);

  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (paused) v.play().catch(() => {});
    else v.pause();
    setPaused(!paused);
  }

  return (
    <>
    <video
      ref={ref}
      className={`hero-film${playing ? " is-playing" : ""} ${className}`.trim()}
      src={src}
      poster={poster || undefined}
      muted
      loop
      playsInline
      preload="metadata"
      disablePictureInPicture
      aria-hidden="true"
      tabIndex={-1}
    />
    {playing && <MotionButton paused={paused} onToggle={toggle} className="motion-btn--film" />}
    </>
  );
}
