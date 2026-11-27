import { NextResponse } from "next/server";
import { requireGm, noStoreJson } from "@/lib/api-guards.server";
import { db, mapDatabaseError } from "@/lib/db/client.server";
import { isValidRoleId } from "@/lib/server-data/game-data";
import type { RoleId } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode: modeParam } = await params;
  const auth = await requireGm(modeParam, request);
  if (auth instanceof NextResponse) return auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "Ogiltig förfrågan." }, { status: 400 });
  }

  const { candidateIds, eligibleIds, parentRoundId } = (body || {}) as {
    candidateIds?: string[];
    eligibleIds?: string[];
    parentRoundId?: string | null;
  };

  if (!candidateIds || !Array.isArray(candidateIds) || candidateIds.length < 2) {
    return noStoreJson({ error: "Välj minst två kandidater." }, { status: 400 });
  }

  if (!candidateIds.every(isValidRoleId)) {
    return noStoreJson({ error: "Ogiltig kandidatlista." }, { status: 400 });
  }

  if (eligibleIds && (!Array.isArray(eligibleIds) || !eligibleIds.every(isValidRoleId))) {
    return noStoreJson({ error: "Ogiltig röstberättigandelista." }, { status: 400 });
  }

  try {
    const roundId = await db.openRound(
      auth.gameId,
      auth.generation,
      candidateIds as RoleId[],
      eligibleIds as RoleId[] | undefined,
      parentRoundId
    );

    const state = await db.getGameState(auth.mode);
    await db.broadcastChange(state.signal_topic, state.revision);

    return noStoreJson({ ok: true, roundId });
  } catch (err) {
    const { status, message } = mapDatabaseError(err);
    return noStoreJson({ error: message }, { status });
  }
}
