"use client";

import { useEffect, useState } from "react";

interface Particle {
  id: number;
  left: number;
  size: number;
  duration: number;
  delay: number;
  symbol?: string;
}

export default function FallingSnow() {
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const symbols = ["❄", "❅", "✦", "•", "•", "•"];
    const count = 32;
    const items: Particle[] = Array.from({ length: count }, (_, i) => {
      const isSymbol = Math.random() > 0.45;
      return {
        id: i,
        left: Math.random() * 100,
        size: isSymbol ? Math.random() * 8 + 10 : Math.random() * 3 + 2,
        duration: Math.random() * 8 + 7,
        delay: Math.random() * 8,
        symbol: isSymbol ? symbols[Math.floor(Math.random() * symbols.length)] : undefined,
      };
    });
    setParticles(items);
  }, []);

  if (particles.length === 0) return null;

  return (
    <div className="snow-container" aria-hidden="true">
      {particles.map((p) =>
        p.symbol ? (
          <span
            key={p.id}
            className="snow-star"
            style={{
              left: `${p.left}%`,
              fontSize: `${p.size}px`,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
            }}
          >
            {p.symbol}
          </span>
        ) : (
          <span
            key={p.id}
            className="snow-flake"
            style={{
              left: `${p.left}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
            }}
          />
        )
      )}
    </div>
  );
}
