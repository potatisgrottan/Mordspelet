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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "Ogiltig förfrågan." }, { status: 400 });
  }

  const { roundId, allowIncomplete } = (body || {}) as {
    roundId?: string;
    allowIncomplete?: boolean;
  };

  if (!roundId || typeof roundId !== "string") {
    return noStoreJson({ error: "Omgångs-ID saknas." }, { status: 400 });
  }

  try {
    await db.closeRound(auth.gameId, auth.generation, roundId, Boolean(allowIncomplete));
    const state = await db.getGameState(auth.mode);
    await db.broadcastChange(state.signal_topic, state.revision);
    return noStoreJson({ ok: true, closed: roundId });
  } catch (err) {
    const { status, message } = mapDatabaseError(err);
    return noStoreJson({ error: message }, { status });
  }
}
