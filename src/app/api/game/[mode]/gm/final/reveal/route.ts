import { NextResponse } from "next/server";
import { requireGm, noStoreJson } from "@/lib/api-guards.server";
import { db, mapDatabaseError } from "@/lib/db/client.server";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode: modeParam } = await params;
  const auth = await requireGm(modeParam, request);
  if (auth instanceof NextResponse) return auth;

  try {
    await db.revealFinal(auth.gameId, auth.generation);
    const state = await db.getGameState(auth.mode);
    await db.broadcastChange(state.signal_topic, state.revision);
    return noStoreJson({ ok: true, finalRevealed: true });
  } catch (err) {
    const { status, message } = mapDatabaseError(err);
    return noStoreJson({ error: message }, { status });
  }
}
