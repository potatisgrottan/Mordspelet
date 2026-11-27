import { redirect } from "next/navigation";
import { lockedRole, getPlayerSession } from "@/lib/session.server";
import { getRolesCatalogue } from "@/lib/server-data/game-data";
import { db } from "@/lib/db/client.server";
import RoleChooser from "@/components/RoleChooser";
import FallingSnow from "@/components/FallingSnow";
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

  const session = await getPlayerSession(mode);
  const isGated = Boolean(session);

  let initialRoles: RoleCatalogueItem[] = [];
  let takenRoles: RoleId[] = [];

  try {
    const gameState = await db.getGameState(mode);
    const claims = await db.getRoleClaims(gameState.id);
    takenRoles = claims.map((c) => c.role_id);
    // If gated, include public catalogue
    if (isGated) {
      initialRoles = getRolesCatalogue(false);
    }
  } catch {}

  return (
    <main>
      <FallingSnow />

      <header className="site-hero">
        <p className="eyebrow">
          BJÄLLERHOLMS HERRGÅRD <span className="ornament">✦</span> 24 DECEMBER 1887
        </p>
        <div className="crest" aria-hidden="true">
          ♜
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
      </header>

      <RoleChooser
        initialRoles={initialRoles}
        initialTakenRoles={takenRoles}
        isGated={isGated}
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
