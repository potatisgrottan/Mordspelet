import { NextResponse } from "next/server";
import { requirePlayer, noStoreJson } from "@/lib/api-guards.server";
import { getPlayerSession, getGmSession } from "@/lib/session.server";
import { db, isAllowedGameMode, mapDatabaseError } from "@/lib/db/client.server";
import { getCandidates, isValidRoleId } from "@/lib/server-data/game-data";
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
  const rounds = await db.getVotingRounds(gameState.id);
  const openRound = rounds.find((r) => r.closed_at === null);

  if (!openRound) {
    return noStoreJson({ open: false });
  }

  // Get all candidates
  const allCandidates = getCandidates();

  let voterRole: RoleId | null = null;
  let isEligible = false;
  let submitted = false;

  if (playerSession) {
    const claims = await db.getRoleClaims(gameState.id);
    const { hashToken } = await import("@/lib/session.server");
    const myClaim = claims.find((c) => c.token_hash === hashToken(playerSession.token));
    if (myClaim) {
      voterRole = myClaim.role_id;
      isEligible = openRound.eligible_ids.includes(voterRole);
      submitted = await db.hasVoted(openRound.id, voterRole);
    }
  }

  // Candidates in round, excluding voter's own role
  const candidatesForVoter = openRound.candidate_ids
    .filter((id) => id !== voterRole)
    .map((id) => allCandidates.find((c) => c.id === id))
    .filter(Boolean);

  return noStoreJson({
    open: true,
    roundId: openRound.id,
    roundNo: openRound.round_no,
    kind: openRound.kind,
    isEligible,
    submitted,
    candidates: candidatesForVoter,
    prompt: "Klicka i den eller dem du tror är skyldiga.",
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode: modeParam } = await params;
  const auth = await requirePlayer(modeParam, request);
  if (auth instanceof NextResponse) return auth;

  if (!auth.activeRole) {
    return noStoreJson({ error: "Du saknar en aktiv roll." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "Ogiltig förfrågan." }, { status: 400 });
  }

  const { roundId, choices } = (body || {}) as {
    roundId?: string;
    choices?: string[];
  };

  if (!roundId || !Array.isArray(choices) || choices.length === 0) {
    return noStoreJson(
      { error: "Välj minst en kandidat du misstänker." },
      { status: 422 }
    );
  }

  // Check valid choices
  const uniqueChoices = new Set(choices);
  if (uniqueChoices.size !== choices.length) {
    return noStoreJson({ error: "Dubbletter i röstval tillåts inte." }, { status: 422 });
  }

  if (choices.includes(auth.activeRole)) {
    return noStoreJson(
      { error: "Du kan inte rösta på din egen roll." },
      { status: 422 }
    );
  }

  if (!choices.every(isValidRoleId)) {
    return noStoreJson({ error: "Ogiltig kandidat." }, { status: 422 });
  }

  try {
    const result = await db.castVote(
      auth.gameId,
      auth.generation,
      roundId,
      auth.tokenHash,
      choices as RoleId[]
    );

    // Broadcast update
    const state = await db.getGameState(auth.mode);
    await db.broadcastChange(state.signal_topic, state.revision);

    return noStoreJson({ ok: true, status: result });
  } catch (err) {
    const { status, message } = mapDatabaseError(err);
    return noStoreJson({ error: message }, { status });
  }
}
