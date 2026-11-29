"use client";

/**
 * Christmas Garland with twinkling fairy lights and pine needles around role cards.
 */
export default function ChristmasGarland() {
  return (
    <div className="christmas-garland" aria-hidden="true">
      {/* Top light strand */}
      <div className="garland-strand garland-strand-top">
        <span className="light-bulb light-gold bulb-1" />
        <span className="light-bulb light-red bulb-2" />
        <span className="light-bulb light-green bulb-3" />
        <span className="light-bulb light-amber bulb-4" />
        <span className="light-bulb light-red bulb-5" />
        <span className="light-bulb light-gold bulb-6" />
      </div>

      {/* Pine needle corner accents */}
      <span className="holly-corner holly-tl">🌿</span>
      <span className="holly-corner holly-tr">🌿</span>
      <span className="holly-corner holly-bl">🌿</span>
      <span className="holly-corner holly-br">🌿</span>
    </div>
  );
}
