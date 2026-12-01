import { NextResponse } from "next/server";
import { getPlayerSession, getGmSession, hashToken } from "@/lib/session.server";
import { db, isAllowedGameMode } from "@/lib/db/client.server";
import { noStoreJson } from "@/lib/api-guards.server";
import { getCandidates } from "@/lib/server-data/game-data";
import type { GameMode, GameStateDTO, RoleId, ClueId } from "@/lib/types";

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
  const claims = await db.getRoleClaims(gameState.id);
  const clues = await db.getClueStatuses(gameState.id);
  const rounds = await db.getVotingRounds(gameState.id);

  let myRole: RoleId | undefined;
  if (playerSession && playerSession.generation === gameState.generation) {
    const tokenHash = hashToken(playerSession.token);
    const myClaim = claims.find((c) => c.token_hash === tokenHash);
    if (myClaim) myRole = myClaim.role_id;
  }

  const takenRoles: RoleId[] = claims.map((c) => c.role_id).sort();
  const revealedClues: ClueId[] = clues
    .filter((c) => c.revealed)
    .map((c) => c.clue_id)
    .sort();

  // Active open round
  const openRound = rounds.find((r) => r.closed_at === null);
  let activeRound: GameStateDTO["activeRound"] = undefined;

  if (openRound) {
    const isEligible = Boolean(myRole && openRound.eligible_ids.includes(myRole));
    let submitted = false;
    if (myRole && isEligible) {
      submitted = await db.hasVoted(openRound.id, myRole);
    }

    activeRound = {
      id: openRound.id,
      roundNo: openRound.round_no,
      kind: openRound.kind,
      candidateIds: openRound.candidate_ids,
      eligibleIds: openRound.eligible_ids,
      submitted,
      isEligible,
    };
  }

  // Published results
  let publishedResults: GameStateDTO["publishedResults"] = null;
  if (gameState.published_round_id) {
    try {
      const tally = await db.tally(gameState.id, gameState.published_round_id);
      const candidates = getCandidates();
      publishedResults = {
        ...tally,
        counts: tally.counts.map((c) => {
          const cand = candidates.find((cd) => cd.id === c.candidateId);
          return {
            ...c,
            name: cand?.name || c.candidateId,
            realName: cand?.realName || "",
            title: cand?.title || "",
            portrait: cand?.portrait || "",
          };
        }),
      };
    } catch {
      publishedResults = null;
    }
  }

  const dto: GameStateDTO = {
    id: gameState.id,
    mode: gameState.mode,
    act: gameState.act,
    generation: gameState.generation,
    revision: gameState.revision,
    signalTopic: gameState.signal_topic,
    myRole,
    takenRoles,
    revealedClues,
    activeRound,
    publishedResults,
    finalAccusationLocked: gameState.final_accusation !== null,
    finalRevealed: gameState.final_revealed,
    serverTime: new Date().toISOString(),
  };

  return noStoreJson(dto);
}
