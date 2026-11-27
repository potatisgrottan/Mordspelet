import { NextResponse } from "next/server";
import { requireGm, noStoreJson } from "@/lib/api-guards.server";
import { getManus, getFacit } from "@/lib/server-data/game-data";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode: modeParam } = await params;
  const auth = await requireGm(modeParam, request);
  if (auth instanceof NextResponse) return auth;

  const manus = getManus();
  const facit = getFacit();

  return noStoreJson({
    pages: manus,
    timeline: facit.timeline,
    evidenceChains: facit.evidenceChains,
    finalScript: facit.finalScript,
    secretMapUrl: `/api/game/${auth.mode}/assets/gm/karta-hemlig`,
  });
}
