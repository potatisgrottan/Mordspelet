import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireGm, noStoreJson } from "@/lib/api-guards.server";
import { db, mapDatabaseError } from "@/lib/db/client.server";
import { getGmCookieName, getSessionCookieName } from "@/lib/session.server";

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

  const { confirmation } = (body || {}) as { confirmation?: string };
  const expectedText = `ÅTERSTÄLL ${auth.mode.toUpperCase()}`;

  if (confirmation !== expectedText) {
    return noStoreJson(
      { error: `Bekräftelsen matchar inte. Skriv exakt "${expectedText}".` },
      { status: 422 }
    );
  }

  try {
    const newGeneration = await db.resetGame(auth.gameId, auth.generation);

    // Invalidate cookies for this mode
    const cookieStore = await cookies();
    cookieStore.delete(getGmCookieName(auth.mode));
    cookieStore.delete(getSessionCookieName(auth.mode));

    const state = await db.getGameState(auth.mode);
    await db.broadcastChange(state.signal_topic, state.revision);

    return noStoreJson({ ok: true, reset: true, newGeneration });
  } catch (err) {
    const { status, message } = mapDatabaseError(err);
    return noStoreJson({ error: message }, { status });
  }
}
