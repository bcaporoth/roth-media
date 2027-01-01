"use client";

// Pause / play for things that move on their own (WCAG 2.2.2).
// People whose device asks for less motion never see the motion or the button.
export default function MotionButton({ paused, onToggle, what = "background video", className = "" }) {
  return (
    <button type="button" className={`motion-btn ${className}`.trim()} onClick={onToggle} aria-label={`${paused ? "Play" : "Pause"} ${what}`}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d={paused ? "M8 5v14l11-7z" : "M7 5h4v14H7zM13 5h4v14h-4z"} fill="currentColor" />
      </svg>
    </button>
  );
}
