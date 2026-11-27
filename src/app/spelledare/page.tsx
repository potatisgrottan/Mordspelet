import { redirect } from "next/navigation";
import { getGmSession } from "@/lib/session.server";
import GmDashboard from "@/components/GmDashboard";
import type { GameMode } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface Props {
  searchParams?: Promise<{ mode?: string }>;
}

export default async function SpelledarePage({ searchParams }: Props) {
  const sp = await searchParams;
  const mode: GameMode = sp?.mode === "test" ? "test" : "live";

  const gmSession = await getGmSession(mode);
  if (!gmSession) {
    // If not logged in as GM, redirect to home
    redirect(`/?mode=${mode}`);
  }

  return <GmDashboard mode={mode} />;
}
