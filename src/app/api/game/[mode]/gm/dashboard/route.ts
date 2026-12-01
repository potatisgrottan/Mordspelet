import { NextResponse } from "next/server";
import { requireGm, noStoreJson } from "@/lib/api-guards.server";
import { db } from "@/lib/db/client.server";
import { getRolesCatalogue, getCluesIndex, getCandidates } from "@/lib/server-data/game-data";
import type { RoleId } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode: modeParam } = await params;
  const auth = await requireGm(modeParam, request);
  if (auth instanceof NextResponse) return auth;

  const gameState = await db.getGameState(auth.mode);
  const claims = await db.getRoleClaims(auth.gameId);
  const clueStatuses = await db.getClueStatuses(auth.gameId);
  const rounds = await db.getVotingRounds(auth.gameId);
  const roles = getRolesCatalogue(true);
  const cluesIndex = getCluesIndex();
  const allCandidates = getCandidates();

  // Roles status
  const rolesWithClaim = roles.map((r) => {
    const claim = claims.find((c) => c.role_id === r.id);
    return {
      id: r.id,
      name: r.name,
      title: r.title,
      family: r.family,
      members: r.members,
      claimed: Boolean(claim),
      claimedAt: claim?.claimed_at,
    };
  });

  // Clues status
  const cluesWithStatus = cluesIndex.map((c) => {
    const st = clueStatuses.find((s) => s.clue_id === c.id);
    return {
      ...c,
      revealed: Boolean(st?.revealed),
      changedAt: st?.changed_at,
    };
  });

  // Open round tally (live for GM only)
  const openRound = rounds.find((r) => r.closed_at === null);
  let openRoundTally = null;
  if (openRound) {
    try {
      const tally = await db.tally(auth.gameId, openRound.id);
      openRoundTally = {
        ...tally,
        counts: tally.counts.map((c) => {
          const cand = allCandidates.find((cd) => cd.id === c.candidateId);
          return {
            ...c,
            name: cand?.name || c.candidateId,
            realName: cand?.realName || "",
          };
        }),
      };
    } catch {}
  }

  // Latest closed round tally for GM review
  const closedRounds = rounds.filter((r) => r.closed_at !== null);
  const latestClosed = closedRounds[closedRounds.length - 1];
  let latestClosedTally = null;
  if (latestClosed) {
    try {
      const tally = await db.tally(auth.gameId, latestClosed.id);
      latestClosedTally = {
        ...tally,
        counts: tally.counts.map((c) => {
          const cand = allCandidates.find((cd) => cd.id === c.candidateId);
          return {
            ...c,
            name: cand?.name || c.candidateId,
            realName: cand?.realName || "",
          };
        }),
      };
    } catch {}
  }

  return noStoreJson({
    gameState: {
      id: gameState.id,
      mode: gameState.mode,
      act: gameState.act,
      generation: gameState.generation,
      revision: gameState.revision,
      signalTopic: gameState.signal_topic,
      finalAccusation: gameState.final_accusation,
      finalRevealed: gameState.final_revealed,
      publishedRoundId: gameState.published_round_id,
      updatedAt: gameState.updated_at,
    },
    roles: rolesWithClaim,
    clues: cluesWithStatus,
    rounds,
    openRoundTally,
    latestClosedTally,
  });
}
