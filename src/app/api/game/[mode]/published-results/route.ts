import { NextResponse } from "next/server";
import { getPlayerSession, getGmSession } from "@/lib/session.server";
import { db, isAllowedGameMode } from "@/lib/db/client.server";
import { noStoreJson } from "@/lib/api-guards.server";
import { getCandidates } from "@/lib/server-data/game-data";
import type { GameMode } from "@/lib/types";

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
  if (!gameState.published_round_id) {
    return noStoreJson({ published: false });
  }

  try {
    const tally = await db.tally(gameState.id, gameState.published_round_id);
    const candidates = getCandidates();

    const countsWithDetails = tally.counts.map((c) => {
      const candidate = candidates.find((cd) => cd.id === c.candidateId);
      return {
        ...c,
        name: candidate?.name || c.candidateId,
        realName: candidate?.realName || "",
        title: candidate?.title || "",
        portrait: candidate?.portrait || "",
      };
    });

    return noStoreJson({
      published: true,
      roundId: tally.roundId,
      roundNo: tally.roundNo,
      submitted: tally.submitted,
      eligible: tally.eligible,
      counts: countsWithDetails,
    });
  } catch {
    return noStoreJson({ published: false });
  }
}
