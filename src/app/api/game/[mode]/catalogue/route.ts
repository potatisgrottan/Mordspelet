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

  // Public role catalogue including player real names
  const catalogue = getRolesCatalogue(true);

  return noStoreJson(catalogue);
}
