import { NextResponse } from "next/server";
import { getPlayerSession, getGmSession } from "@/lib/session.server";
import { db, isAllowedGameMode } from "@/lib/db/client.server";
import { noStoreJson } from "@/lib/api-guards.server";
import { getCluesIndex, getClueDetail, isValidClueId } from "@/lib/server-data/game-data";
import type { GameMode, ClueId } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode: modeParam } = await params;
  if (!isAllowedGameMode(modeParam)) {
    return noStoreJson({ error: "Ogiltigt spelläge." }, { status: 400 });
  }
  const mode = modeParam as GameMode;

  const playerSession = await getPlayerSession(mode);
  const gmSession = await getGmSession(mode);

  if (!playerSession && !gmSession) {
    return noStoreJson({ error: "Session saknas." }, { status: 401 });
  }

  const gameState = await db.getGameState(mode);
  const statuses = await db.getClueStatuses(gameState.id);
  const index = getCluesIndex();

  if (gmSession) {
    // GM gets all clues with reveal status
    const allClues = index.map((c) => {
      const st = statuses.find((s) => s.clue_id === c.id);
      const detail = getClueDetail(c.id);
      return {
        ...c,
        subtitle: detail?.subtitle,
        text: detail?.text,
        revealed: Boolean(st?.revealed),
        imageUrl: `/api/game/${mode}/clues/${c.id}/image`,
      };
    });
    return noStoreJson(allClues);
  }

  // Players only receive revealed clues
  const revealedIds = new Set(
    statuses.filter((s) => s.revealed).map((s) => s.clue_id)
  );

  const revealedClues = index
    .filter((c) => revealedIds.has(c.id))
    .map((c) => {
      const detail = getClueDetail(c.id);
      return {
        ...c,
        subtitle: detail?.subtitle,
        text: detail?.text,
        revealed: true,
        imageUrl: `/api/game/${mode}/clues/${c.id}/image`,
      };
    });

  return noStoreJson(revealedClues);
}
