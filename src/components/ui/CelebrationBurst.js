"use client";

import { useEffect } from "react";

const pieces = [
  [-105, -72, "#60498b"], [-70, -116, "#a7bbdc"], [-26, -88, "#b8a2db"], [18, -122, "#7b68a7"], [62, -92, "#9bb1d4"], [104, -68, "#60498b"],
  [-122, -22, "#a7bbdc"], [-83, 22, "#7b68a7"], [-46, 76, "#60498b"], [8, 50, "#a7bbdc"], [56, 90, "#b8a2db"], [118, 24, "#7b68a7"],
];

export default function CelebrationBurst({ event, onDone }) {
  useEffect(() => {
    if (!event) return undefined;
    const timer = window.setTimeout(() => onDone(event.id), 1050);
    return () => window.clearTimeout(timer);
  }, [event, onDone]);

  if (!event) return null;
  return (
    <div className="pace-celebration" aria-hidden="true">
      {pieces.map(([x, y, color], index) => <span key={`${event.id}-${index}`} className="pace-celebration-piece" style={{ "--x": `${x}px`, "--y": `${y}px`, "--piece-color": color, "--piece-delay": `${index % 4 * 18}ms`, "--piece-rotate": `${index * 47}deg` }} />)}
    </div>
  );
}
