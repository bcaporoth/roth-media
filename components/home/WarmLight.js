"use client";
// The moving background of the homepage (2026-12-25, Brandon: "can you make
// the background dynamic… so it's like waves"). Slow waves of amber light roll
// across behind the whole page. They lift gently under the mouse and shift as
// you scroll. Drawn small and stretched up by the browser, which keeps them
// soft and cheap; about 30 frames a second, and only while the tab is showing.
// People who ask their device for less motion get one still wave, and the
// pause button on the hero film (HeroLoop.js) stops the waves with it.
import { useEffect, useRef } from "react";

// Each wave: resting height (share of the screen), swell, length, speed, depth, colour, strength.
const WAVES = [
  { y: 0.2, amp: 0.1, len: 1.25, speed: 0.16, deep: 0.42, rgb: "214, 150, 78", a: 0.2 },
  { y: 0.44, amp: 0.13, len: 0.95, speed: -0.21, deep: 0.4, rgb: "196, 88, 44", a: 0.27 },
  { y: 0.64, amp: 0.11, len: 1.5, speed: 0.27, deep: 0.36, rgb: "236, 152, 66", a: 0.25 },
  { y: 0.84, amp: 0.09, len: 1.1, speed: -0.34, deep: 0.34, rgb: "168, 62, 38", a: 0.34 },
];
const COL = 2; // width of one drawn slice, in canvas pixels

// One slice of a wave: a lit crest that melts away downward.
function strip({ rgb, a }) {
  const c = document.createElement("canvas");
  c.width = 1;
  c.height = 128;
  const g = c.getContext("2d");
  const f = g.createLinearGradient(0, 0, 0, 128);
  f.addColorStop(0, `rgba(${rgb}, 0)`);
  f.addColorStop(0.1, `rgba(${rgb}, ${a})`);
  f.addColorStop(0.42, `rgba(${rgb}, ${a * 0.42})`);
  f.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = f;
  g.fillRect(0, 0, 1, 128);
  return c;
}

export default function WarmLight() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const g = el && el.getContext("2d");
    if (!g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const strips = WAVES.map(strip);
    let w = 0, h = 0, raf = 0, last = 0, t = 8;
    const want = { x: 0.7, lift: 0, s: window.scrollY };
    const now = { ...want };

    const draw = () => {
      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = "lighter";
      // On a narrow phone the same wave would look like a steep hill: stretch it out.
      const span = Math.max(1, 900 / window.innerWidth);
      WAVES.forEach((v, i) => {
        const p = t * v.speed + now.s * 0.0011 * (i % 2 ? -1 : 1);
        for (let x = 0; x < w; x += COL) {
          const u = x / w;
          const k = (u / (v.len * span)) * Math.PI * 2;
          const near = (u - now.x) / 0.2;
          const y = v.y
            + v.amp * (0.68 * Math.sin(k + p + i * 1.7) + 0.32 * Math.sin(k * 2.1 - p * 1.4 + i))
            - now.lift * 0.075 * Math.exp(-near * near);
          g.drawImage(strips[i], x, y * h, COL, v.deep * h);
        }
      });
    };
    const size = () => {
      w = el.width = Math.min(480, Math.max(200, Math.round(window.innerWidth / 3)));
      h = el.height = Math.round((w * el.clientHeight) / el.clientWidth);
      draw();
    };
    const tick = (ms) => {
      raf = requestAnimationFrame(tick);
      const dt = ms - last;
      if (dt < 32) return;
      last = ms;
      t += Math.min(dt, 100) / 1000;
      now.x += (want.x - now.x) * 0.07;
      now.lift += (want.lift - now.lift) * 0.05;
      now.s += (want.s - now.s) * 0.1;
      draw();
    };
    const onMove = (e) => { want.x = e.clientX / window.innerWidth; want.lift = 1; };
    const onLeave = () => { want.lift = 0; };
    const onScroll = () => { want.s = window.scrollY; };

    const onPause = (e) => { cancelAnimationFrame(raf); if (!e.detail) raf = requestAnimationFrame(tick); };

    size();
    // Phones resize the window as their address bar hides; only a new width needs a redraw.
    let lastW = window.innerWidth;
    const onResize = () => { if (mouse || window.innerWidth !== lastW) { lastW = window.innerWidth; size(); } };
    window.addEventListener("resize", onResize);
    if (!still) {
      raf = requestAnimationFrame(tick);
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("rm-motion", onPause);
      if (mouse) {
        window.addEventListener("pointermove", onMove, { passive: true });
        document.documentElement.addEventListener("pointerleave", onLeave);
      }
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("rm-motion", onPause);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <canvas className="cin-light" ref={ref} aria-hidden="true" />;
}
