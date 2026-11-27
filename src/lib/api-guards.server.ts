import "server-only";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getPlayerSession,
  getGmSession,
  validateMutationOrigin,
  hashToken,
} from "./session.server";
import { db, isAllowedGameMode, mapDatabaseError } from "./db/client.server";
import type { GameMode, RoleId, SessionPayload, GmSessionPayload } from "./types";

export interface AuthenticatedPlayerContext {
  mode: GameMode;
  gameId: string;
  generation: number;
  session: SessionPayload;
  tokenHash: string;
  activeRole: RoleId | null;
}

export interface AuthenticatedGmContext {
  mode: GameMode;
  gameId: string;
  generation: number;
  session: GmSessionPayload;
}

export function noStoreJson(data: unknown, init?: ResponseInit): NextResponse {
  const response = NextResponse.json(data, init);
  response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  response.headers.set("Pragma", "no-cache");
  return response;
}

export async function requirePlayer(
  modeParam: string,
  request?: Request
): Promise<AuthenticatedPlayerContext | NextResponse> {
  if (!isAllowedGameMode(modeParam)) {
    return noStoreJson({ error: "Ogiltigt spelläge." }, { status: 400 });
  }
  const mode = modeParam as GameMode;

  if (request && ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    if (!validateMutationOrigin(request)) {
      return noStoreJson({ error: "Ogiltigt ursprung (CSRF)." }, { status: 403 });
    }
  }

  const session = await getPlayerSession(mode);
  if (!session) {
    return noStoreJson({ error: "Ingen aktiv session. Ange inträdeskoden." }, { status: 401 });
  }

  const gameState = await db.getGameState(mode);
  if (gameState.generation !== session.generation) {
    return noStoreJson(
      { error: "Spelet har startats om. Ange inträdeskoden på nytt." },
      { status: 409 }
    );
  }

  const tokenHash = hashToken(session.token);
  const claims = await db.getRoleClaims(gameState.id);
  const activeClaim = claims.find((c) => c.token_hash === tokenHash);

  return {
    mode,
    gameId: gameState.id,
    generation: gameState.generation,
    session,
    tokenHash,
    activeRole: activeClaim ? activeClaim.role_id : null,
  };
}

export async function requireGm(
  modeParam: string,
  request?: Request
): Promise<AuthenticatedGmContext | NextResponse> {
  if (!isAllowedGameMode(modeParam)) {
    return noStoreJson({ error: "Ogiltigt spelläge." }, { status: 400 });
  }
  const mode = modeParam as GameMode;

  if (request && ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    if (!validateMutationOrigin(request)) {
      return noStoreJson({ error: "Ogiltigt ursprung (CSRF)." }, { status: 403 });
    }
  }

  const session = await getGmSession(mode);
  if (!session) {
    return noStoreJson({ error: "Spelledarbehörighet saknas. Ange PIN-kod." }, { status: 401 });
  }

  const gameState = await db.getGameState(mode);
  if (gameState.generation !== session.generation) {
    return noStoreJson(
      { error: "Spelet har startats om. Logga in med PIN på nytt." },
      { status: 409 }
    );
  }

  return {
    mode,
    gameId: gameState.id,
    generation: gameState.generation,
    session,
  };
}
