export default function ChristmasTree({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 120"
      className={`christmas-tree-svg ${className}`}
      width="78"
      height="94"
      aria-hidden="true"
      style={{ overflow: "visible", display: "block" }}
    >
      <defs>
        {/* Needle foliage gradients */}
        <linearGradient id="treeTierTop" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#2e7d4c" />
          <stop offset="100%" stopColor="#143e24" />
        </linearGradient>
        <linearGradient id="treeTierMid" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#276b41" />
          <stop offset="100%" stopColor="#11361f" />
        </linearGradient>
        <linearGradient id="treeTierBot" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1f5835" />
          <stop offset="100%" stopColor="#0d2917" />
        </linearGradient>

        {/* Tree trunk & brass stand */}
        <linearGradient id="treeTrunk" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#3d2213" />
          <stop offset="50%" stopColor="#5c361e" />
          <stop offset="100%" stopColor="#3d2213" />
        </linearGradient>
        <linearGradient id="treeStand" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8a6e30" />
          <stop offset="45%" stopColor="#ffd700" />
          <stop offset="70%" stopColor="#c5a059" />
          <stop offset="100%" stopColor="#6e5522" />
        </linearGradient>

        {/* Star & Golden Glow */}
        <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="35%" stopColor="#ffe680" />
          <stop offset="75%" stopColor="#ffb700" />
          <stop offset="100%" stopColor="#d48800" />
        </radialGradient>

        {/* Bauble sphere gradients */}
        <radialGradient id="baubleRed" cx="35%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#ff99a8" />
          <stop offset="40%" stopColor="#e61f3d" />
          <stop offset="85%" stopColor="#8a0c20" />
          <stop offset="100%" stopColor="#4a040e" />
        </radialGradient>

        <radialGradient id="baubleGold" cx="35%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#fff9d6" />
          <stop offset="40%" stopColor="#ffd700" />
          <stop offset="80%" stopColor="#b8860b" />
          <stop offset="100%" stopColor="#664b06" />
        </radialGradient>

        <radialGradient id="baubleBlue" cx="35%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#b3f0ff" />
          <stop offset="40%" stopColor="#00b4d8" />
          <stop offset="80%" stopColor="#005f73" />
          <stop offset="100%" stopColor="#002933" />
        </radialGradient>

        <radialGradient id="baublePurple" cx="35%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#f5d0fe" />
          <stop offset="40%" stopColor="#c084fc" />
          <stop offset="80%" stopColor="#7e22ce" />
          <stop offset="100%" stopColor="#3b0764" />
        </radialGradient>

        {/* Candle light filter */}
        <filter id="candleGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="starBloom" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* 1. Trunk & Stand */}
      <rect x="45" y="96" width="10" height="13" rx="1" fill="url(#treeTrunk)" />
      {/* Brass antique stand / tub */}
      <polygon points="36,118 64,118 67,108 33,108" fill="url(#treeStand)" />
      <ellipse cx="50" cy="108" rx="17" ry="2.5" fill="#ffd700" opacity="0.6" />
      <ellipse cx="50" cy="118" rx="14" ry="2" fill="#523e16" />

      {/* 2. Foliage Layer 3 (Bottom Tier) */}
      <path
        d="M50 56 Q67 76 87 97 C76 101 64 97 50 96 C36 97 24 101 13 97 Q33 76 50 56 Z"
        fill="url(#treeTierBot)"
        stroke="#11361f"
        strokeWidth="0.8"
      />
      {/* Needle detail shadow & highlight accents */}
      <path d="M22 92 Q36 86 50 88 Q64 86 78 92" fill="none" stroke="#2b7546" strokeWidth="1" opacity="0.4" />

      {/* 3. Foliage Layer 2 (Middle Tier) */}
      <path
        d="M50 36 Q64 54 80 73 C70 76 60 73 50 72 C40 73 30 76 20 73 Q36 54 50 36 Z"
        fill="url(#treeTierMid)"
        stroke="#143e24"
        strokeWidth="0.8"
      />
      <path d="M28 68 Q39 63 50 64 Q61 63 72 68" fill="none" stroke="#38945a" strokeWidth="1" opacity="0.4" />

      {/* 4. Foliage Layer 1 (Top Tier) */}
      <path
        d="M50 16 Q60 33 71 50 C63 53 56 50 50 49 C44 50 37 53 29 50 Q40 33 50 16 Z"
        fill="url(#treeTierTop)"
        stroke="#194d2d"
        strokeWidth="0.8"
      />
      <path d="M36 46 Q43 42 50 43 Q57 42 64 46" fill="none" stroke="#48b871" strokeWidth="1" opacity="0.45" />

      {/* 5. Golden Tinsel Garlands with beaded drops */}
      <path
        d="M38 38 Q50 47 62 38"
        fill="none"
        stroke="#ffd700"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeDasharray="2.5 1.5"
        opacity="0.9"
      />
      <path
        d="M30 60 Q50 73 70 60"
        fill="none"
        stroke="#ffd700"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeDasharray="3 1.5"
        opacity="0.95"
      />
      <path
        d="M22 83 Q50 99 78 83"
        fill="none"
        stroke="#ffd700"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="3.5 1.8"
        opacity="0.95"
      />

      {/* 6. Colorful Victorian Glass Baubles (Glossy Ornaments) */}
      {/* Top Tier Baubles */}
      <circle cx="43" cy="44" r="3.2" fill="url(#baubleRed)" />
      <circle cx="57" cy="43" r="3.2" fill="url(#baubleGold)" />
      <circle cx="50" cy="34" r="2.8" fill="url(#baubleBlue)" />

      {/* Middle Tier Baubles */}
      <circle cx="34" cy="64" r="3.6" fill="url(#baubleGold)" />
      <circle cx="48" cy="62" r="3.8" fill="url(#baubleRed)" />
      <circle cx="63" cy="61" r="3.4" fill="url(#baublePurple)" />
      <circle cx="72" cy="69" r="3.4" fill="url(#baubleGold)" />
      <circle cx="27" cy="70" r="3.4" fill="url(#baubleRed)" />

      {/* Bottom Tier Baubles */}
      <circle cx="21" cy="91" r="4.0" fill="url(#baubleGold)" />
      <circle cx="36" cy="85" r="3.8" fill="url(#baubleRed)" />
      <circle cx="50" cy="86" r="4.2" fill="url(#baubleBlue)" />
      <circle cx="64" cy="84" r="3.8" fill="url(#baubleGold)" />
      <circle cx="79" cy="90" r="4.0" fill="url(#baubleRed)" />
      <circle cx="43" cy="94" r="3.5" fill="url(#baublePurple)" />
      <circle cx="58" cy="94" r="3.5" fill="url(#baubleGold)" />

      {/* Specular White Highlights on Baubles */}
      <circle cx="41.8" cy="42.8" r="0.9" fill="#ffffff" opacity="0.85" />
      <circle cx="55.8" cy="41.8" r="0.9" fill="#ffffff" opacity="0.85" />
      <circle cx="32.8" cy="62.6" r="1" fill="#ffffff" opacity="0.85" />
      <circle cx="46.6" cy="60.6" r="1.1" fill="#ffffff" opacity="0.85" />
      <circle cx="61.8" cy="59.8" r="1" fill="#ffffff" opacity="0.85" />
      <circle cx="19.6" cy="89.5" r="1.1" fill="#ffffff" opacity="0.85" />
      <circle cx="34.6" cy="83.6" r="1.1" fill="#ffffff" opacity="0.85" />
      <circle cx="48.5" cy="84.5" r="1.2" fill="#ffffff" opacity="0.85" />
      <circle cx="62.6" cy="82.6" r="1.1" fill="#ffffff" opacity="0.85" />
      <circle cx="77.6" cy="88.5" r="1.1" fill="#ffffff" opacity="0.85" />

      {/* 7. Twinkling Candle Lights / Star Sparkles */}
      {/* Candle 1 (left top) */}
      <ellipse cx="30" cy="48" rx="1.6" ry="2.6" fill="#fff5a6" filter="url(#candleGlow)" className="tree-candle-1" />
      {/* Candle 2 (right top) */}
      <ellipse cx="70" cy="48" rx="1.6" ry="2.6" fill="#fff5a6" filter="url(#candleGlow)" className="tree-candle-2" />
      {/* Candle 3 (left mid) */}
      <ellipse cx="21" cy="71" rx="1.8" ry="2.8" fill="#fff5a6" filter="url(#candleGlow)" className="tree-candle-3" />
      {/* Candle 4 (right mid) */}
      <ellipse cx="79" cy="71" rx="1.8" ry="2.8" fill="#fff5a6" filter="url(#candleGlow)" className="tree-candle-1" />
      {/* Candle 5 (left bot) */}
      <ellipse cx="14" cy="95" rx="1.8" ry="3.0" fill="#fff5a6" filter="url(#candleGlow)" className="tree-candle-2" />
      {/* Candle 6 (right bot) */}
      <ellipse cx="86" cy="95" rx="1.8" ry="3.0" fill="#fff5a6" filter="url(#candleGlow)" className="tree-candle-3" />
      {/* Candle 7 (inner center) */}
      <ellipse cx="50" cy="48" rx="1.5" ry="2.5" fill="#ffe066" filter="url(#candleGlow)" className="tree-candle-1" />
      <ellipse cx="50" cy="72" rx="1.6" ry="2.6" fill="#ffe066" filter="url(#candleGlow)" className="tree-candle-2" />

      {/* 8. Glowing Golden Top Star (radiant 8-point Victorian star) */}
      <g filter="url(#starBloom)">
        {/* Star back glow */}
        <circle cx="50" cy="14" r="9" fill="#ffd700" opacity="0.3" />
        {/* 8-point gold star */}
        <polygon
          points="50,2 53.2,10 62,10.8 55.4,16.2 57.6,24.6 50,19.8 42.4,24.6 44.6,16.2 38,10.8 46.8,10"
          fill="url(#starGlow)"
          stroke="#fff0a0"
          strokeWidth="0.6"
        />
        {/* Center brilliant sparkle */}
        <circle cx="50" cy="14" r="2.2" fill="#ffffff" />
      </g>
    </svg>
  );
}
