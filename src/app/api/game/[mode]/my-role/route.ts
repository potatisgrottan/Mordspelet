import { NextResponse } from "next/server";
import { requirePlayer, noStoreJson } from "@/lib/api-guards.server";
import { getPrivateRoleCard } from "@/lib/server-data/game-data";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode: modeParam } = await params;
  const auth = await requirePlayer(modeParam, request);
  if (auth instanceof NextResponse) return auth;

  if (!auth.activeRole) {
    return noStoreJson(
      { error: "Du har inte valt någon roll än eller din roll har återställts av spelledaren." },
      { status: 403 }
    );
  }

  const card = getPrivateRoleCard(auth.activeRole);
  if (!card) {
    return noStoreJson({ error: "Rollkort kunde inte hittas." }, { status: 404 });
  }

  return noStoreJson(card);
}
