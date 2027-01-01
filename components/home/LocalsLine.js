"use client";

// The drifting line of names on the homepage, with a pause button.
// The second copy of the names only makes the loop seamless, so it is hidden
// from screen readers.
import { useState } from "react";
import MotionButton from "../MotionButton";

export default function LocalsLine({ names }) {
  const [paused, setPaused] = useState(false);
  return (
    <div className={"cin-locals cin-rise" + (paused ? " is-paused" : "")}>
      <p className="cin-locals-kick">
        <span>Neighbors I&apos;ve worked with</span>
        <MotionButton paused={paused} onToggle={() => setPaused(!paused)} what="moving names" />
      </p>
      <div className="cin-locals-view">
        <ul className="cin-locals-track">
          {names.map((n) => <li key={n}>{n}</li>)}
          {names.map((n) => <li key={`${n}-2`} aria-hidden="true">{n}</li>)}
        </ul>
      </div>
    </div>
  );
}
