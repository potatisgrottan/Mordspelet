"use client";

/**
 * Festive swaying Christmas baubles hanging from the top edge of the manor.
 */
export default function ChristmasBaubles() {
  return (
    <div className="baubles-container" aria-hidden="true">
      {/* Bauble 1: Golden star ball on left */}
      <div className="bauble-hanger bauble-1">
        <div className="bauble-string" style={{ height: "48px" }} />
        <div className="bauble-cap" />
        <div className="bauble-ball bauble-gold">
          <span className="bauble-sparkle">✦</span>
        </div>
      </div>

      {/* Bauble 2: Wine-red ornament on left-center */}
      <div className="bauble-hanger bauble-2">
        <div className="bauble-string" style={{ height: "72px" }} />
        <div className="bauble-cap" />
        <div className="bauble-ball bauble-wine">
          <span className="bauble-sparkle">❦</span>
        </div>
      </div>

      {/* Bauble 3: Emerald green droplet on right-center */}
      <div className="bauble-hanger bauble-3">
        <div className="bauble-string" style={{ height: "64px" }} />
        <div className="bauble-cap" />
        <div className="bauble-ball bauble-green">
          <span className="bauble-sparkle">❅</span>
        </div>
      </div>

      {/* Bauble 4: Golden ornament on right */}
      <div className="bauble-hanger bauble-4">
        <div className="bauble-string" style={{ height: "52px" }} />
        <div className="bauble-cap" />
        <div className="bauble-ball bauble-ruby">
          <span className="bauble-sparkle">✦</span>
        </div>
      </div>
    </div>
  );
}
