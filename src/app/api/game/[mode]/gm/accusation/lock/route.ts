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

  const { choices } = (body || {}) as { choices?: string[] };
  if (!choices || !Array.isArray(choices) || choices.length === 0 || !choices.every(isValidRoleId)) {
    return noStoreJson({ error: "Välj minst en giltig kandidat för anklagelsen." }, { status: 400 });
  }

  try {
    await db.lockAccusation(auth.gameId, auth.generation, choices as RoleId[]);
    const state = await db.getGameState(auth.mode);
    await db.broadcastChange(state.signal_topic, state.revision);
    return noStoreJson({ ok: true, lockedAccusation: choices });
  } catch (err) {
    const { status, message } = mapDatabaseError(err);
    return noStoreJson({ error: message }, { status });
  }
}
