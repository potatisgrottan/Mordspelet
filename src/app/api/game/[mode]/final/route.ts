import { NextResponse } from "next/server";
import { getPlayerSession, getGmSession } from "@/lib/session.server";
import { db, isAllowedGameMode } from "@/lib/db/client.server";
import { noStoreJson } from "@/lib/api-guards.server";
import { getFacit, scoreAccusation, getCandidates } from "@/lib/server-data/game-data";
import type { GameMode, RoleId } from "@/lib/types";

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

  // If final is not revealed and user is not GM, deny
  if (!gameState.final_revealed && !gmSession) {
    return noStoreJson({ revealed: false });
  }

  const facit = getFacit();
  const allCandidates = getCandidates();

  let outcome: "vinst" | "oavgjort" | "förlust" | null = null;
  if (gameState.final_accusation) {
    outcome = scoreAccusation(gameState.final_accusation as RoleId[]);
  }

  const accusationDetails = (gameState.final_accusation || []).map((id) => {
    const c = allCandidates.find((cd) => cd.id === id);
    return {
      id,
      name: c?.name || id,
      realName: c?.realName || "",
      title: c?.title || "",
    };
  });

  const correctDetails = facit.correctCandidateIds.map((id) => {
    const c = allCandidates.find((cd) => cd.id === id);
    return {
      id,
      name: c?.name || id,
      realName: c?.realName || "",
      title: c?.title || "",
    };
  });

  return noStoreJson({
    revealed: gameState.final_revealed,
    accusationLocked: gameState.final_accusation !== null,
    outcome,
    accusation: accusationDetails,
    correctCandidates: correctDetails,
    finalScript: facit.finalScript,
    timeline: facit.timeline,
    evidenceChains: facit.evidenceChains,
    santaPortraits: [
      `/api/game/${mode}/assets/gm/algot-rask`,
      `/api/game/${mode}/assets/gm/riktiga-tomten`,
    ],
  });
}
