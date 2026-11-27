import { NextResponse } from "next/server";
import { getPlayerSession, getGmSession } from "@/lib/session.server";
import { isAllowedGameMode } from "@/lib/db/client.server";
import { noStoreJson } from "@/lib/api-guards.server";
import { getRolesCatalogue } from "@/lib/server-data/game-data";
import type { GameMode } from "@/lib/types";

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

  // After gate code entry, return roles catalogue (without realNames before role is claimed or voting)
  const isGated = Boolean(playerSession || gmSession);
  const includeRealNames = Boolean(gmSession || playerSession?.roleId);
  const catalogue = getRolesCatalogue(includeRealNames);

  return noStoreJson(catalogue);
}
