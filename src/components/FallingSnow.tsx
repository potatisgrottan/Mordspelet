"use client";

import { useEffect, useState } from "react";

export default function FallingSnow() {
  const [flakes, setFlakes] = useState<
    { id: number; left: number; size: number; duration: number; delay: number }[]
  >([]);

  useEffect(() => {
    // Respect user's motion preferences
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const count = 28;
    const items = Array.from({ length: count }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      size: Math.random() * 3 + 2,
      duration: Math.random() * 7 + 6,
      delay: Math.random() * 8,
    }));
    setFlakes(items);
  }, []);

  if (flakes.length === 0) return null;

  return (
    <div className="snow-container" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.id}
          className="snow-flake"
          style={{
            left: `${f.left}%`,
            width: `${f.size}px`,
            height: `${f.size}px`,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
