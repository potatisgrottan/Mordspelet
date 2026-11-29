import { redirect } from "next/navigation";
import { lockedRole } from "@/lib/session.server";
import { getRolesCatalogue } from "@/lib/server-data/game-data";
import { db } from "@/lib/db/client.server";
import RoleChooser from "@/components/RoleChooser";
import FallingSnow from "@/components/FallingSnow";
import ChristmasBaubles from "@/components/ChristmasBaubles";
import ChristmasTree from "@/components/ChristmasTree";
import type { GameMode, RoleId, RoleCatalogueItem } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ mode?: string }>;
}) {
  const sp = await searchParams;
  const mode: GameMode = sp?.mode === "test" ? "test" : "live";

  // If phone already locked a role, redirect straight to their role card
  const claimedRole = await lockedRole(mode);
  if (claimedRole) {
    redirect(`/roll/${claimedRole}?mode=${mode}`);
  }

  let takenRoles: RoleId[] = [];
  try {
    const gameState = await db.getGameState(mode);
    const claims = await db.getRoleClaims(gameState.id);
    takenRoles = claims.map((c) => c.role_id);
  } catch {}

  const initialRoles: RoleCatalogueItem[] = getRolesCatalogue(false);

  return (
    <main>
      <FallingSnow />
      <ChristmasBaubles />

      <header className="site-hero">
        {/* Layered atmospheric manor background with winter vignette */}
        <div className="hero-manor-backdrop" aria-hidden="true">
          <img
            src={`/api/game/${mode}/assets/image/herrgard`}
            alt=""
            className="hero-manor-image"
          />
          <div className="hero-manor-overlay" />
          <div className="hero-window-glow" />
        </div>

        <div className="hero-content">
          <p className="eyebrow">
            BJÄLLERHOLMS HERRGÅRD <span className="ornament">✦</span> 24 DECEMBER 1887
          </p>
          <div className="crest" aria-hidden="true">
            <ChristmasTree />
          </div>
          <h1>
            Mordet på tomten
            <em>– En stygg jul –</em>
          </h1>
          <div className="hero-divider" aria-hidden="true">
            <span>❦</span>
          </div>
          <p className="hero-intro">
            Snön yr utanför fönstren. Brasorna sprakar och juldofterna sprider sig.
            <br />
            Men i den stora julsläden på gårdsplanen har ett fruktansvärt brott begåtts.
          </p>
          <p className="hero-cta">Vem är du i afton?</p>
        </div>
      </header>

      <RoleChooser
        initialRoles={initialRoles}
        initialTakenRoles={takenRoles}
        mode={mode}
      />

      <footer className="home-footer">
        <span>ETT VAL PER MOBIL</span>
        <span>❦</span>
        <span>HÅLL DINA HEMLIGHETER FÖRTROLIGA</span>
      </footer>
    </main>
  );
}
