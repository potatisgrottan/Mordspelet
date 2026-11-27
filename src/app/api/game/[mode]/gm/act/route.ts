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

  const { act } = (body || {}) as { act?: number };
  if (!act || act < 1 || act > 3) {
    return noStoreJson({ error: "Akt måste vara 1, 2 eller 3." }, { status: 400 });
  }

  try {
    await db.setAct(auth.gameId, auth.generation, act);
    const state = await db.getGameState(auth.mode);
    await db.broadcastChange(state.signal_topic, state.revision);
    return noStoreJson({ ok: true, act });
  } catch (err) {
    const { status, message } = mapDatabaseError(err);
    return noStoreJson({ error: message }, { status });
  }
}
