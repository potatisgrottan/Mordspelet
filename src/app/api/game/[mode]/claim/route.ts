import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getPlayerSession,
  generateSecureToken,
  hashToken,
  signPayload,
  getSessionCookieName,
  getSessionTtlSeconds,
  validateMutationOrigin,
} from "@/lib/session.server";
import { noStoreJson } from "@/lib/api-guards.server";
import { db, isAllowedGameMode, mapDatabaseError } from "@/lib/db/client.server";
import { isValidRoleId } from "@/lib/server-data/game-data";
import type { GameMode, RoleId, SessionPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode: modeParam } = await params;
  if (!isAllowedGameMode(modeParam)) {
    return noStoreJson({ error: "Ogiltigt spelläge." }, { status: 400 });
  }
  const mode = modeParam as GameMode;

  if (!validateMutationOrigin(request)) {
    return noStoreJson({ error: "Ogiltigt ursprung." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "Ogiltig förfrågan." }, { status: 400 });
  }

  const { roleId } = (body || {}) as { roleId?: string };
  if (!roleId || !isValidRoleId(roleId)) {
    return noStoreJson({ error: "Ogiltigt roll-ID." }, { status: 400 });
  }

  const gameState = await db.getGameState(mode);
  const cookieStore = await cookies();
  let session = await getPlayerSession(mode);

  let token: string;
  const ttl = getSessionTtlSeconds();

  if (!session || session.generation !== gameState.generation) {
    token = generateSecureToken();
    session = {
      token,
      type: "guest",
      mode,
      gameId: gameState.id,
      generation: gameState.generation,
      exp: Math.floor(Date.now() / 1000) + ttl,
    };
  } else {
    token = session.token;
  }

  const tokenHash = hashToken(token);

  try {
    const claimedRole = await db.claim(
      gameState.id,
      gameState.generation,
      roleId as RoleId,
      tokenHash
    );

    // Update cookie with active claimed role
    const updatedPayload: SessionPayload = {
      token,
      type: "player",
      mode,
      gameId: gameState.id,
      generation: gameState.generation,
      roleId: claimedRole as RoleId,
      exp: Math.floor(Date.now() / 1000) + ttl,
    };

    cookieStore.set(getSessionCookieName(mode), signPayload(updatedPayload), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ttl,
    });

    // Notify realtime listeners
    await db.broadcastChange(gameState.signal_topic, gameState.revision);

    return noStoreJson({ ok: true, roleId: claimedRole });
  } catch (err) {
    const { status, message } = mapDatabaseError(err);
    return noStoreJson({ error: message }, { status });
  }
}
