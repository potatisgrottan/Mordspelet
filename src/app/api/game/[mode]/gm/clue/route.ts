import { NextResponse } from "next/server";
import { requireGm, noStoreJson } from "@/lib/api-guards.server";
import { db, mapDatabaseError } from "@/lib/db/client.server";
import { isValidClueId } from "@/lib/server-data/game-data";
import type { ClueId } from "@/lib/types";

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

  const { clueId, revealed } = (body || {}) as {
    clueId?: string;
    revealed?: boolean;
  };

  if (!clueId || !isValidClueId(clueId) || typeof revealed !== "boolean") {
    return noStoreJson({ error: "Ogiltigt ledtråds-ID eller status." }, { status: 400 });
  }

  try {
    await db.setClue(auth.gameId, auth.generation, clueId as ClueId, revealed);
    const state = await db.getGameState(auth.mode);
    await db.broadcastChange(state.signal_topic, state.revision);
    return noStoreJson({ ok: true, clueId, revealed });
  } catch (err) {
    const { status, message } = mapDatabaseError(err);
    return noStoreJson({ error: message }, { status });
  }
}
