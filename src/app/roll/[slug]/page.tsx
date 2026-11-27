import { redirect, notFound } from "next/navigation";
import { normalizeToRoleId } from "@/lib/roles-public";
import { lockedRole } from "@/lib/session.server";
import { getRolesCatalogue, getPrivateRoleCard } from "@/lib/server-data/game-data";
import PlayerApp from "@/components/PlayerApp";
import RoleLock from "@/components/RoleLock";
import type { GameMode, RoleId } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface Props {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ mode?: string }>;
}

export default async function RolePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const mode: GameMode = sp?.mode === "test" ? "test" : "live";

  const requestedRoleId = normalizeToRoleId(slug);
  if (!requestedRoleId) notFound();

  // Verify server session
  const activeRole = await lockedRole(mode);
  if (!activeRole) {
    redirect(`/?mode=${mode}`);
  }

  // Accessing a different role always redirects back to the player's own locked role
  if (activeRole !== requestedRoleId) {
    redirect(`/roll/${activeRole}?mode=${mode}`);
  }

  const allRoles = getRolesCatalogue(true);
  const roleData = allRoles.find((r) => r.id === requestedRoleId);
  const privateCard = getPrivateRoleCard(requestedRoleId);

  if (!roleData || !privateCard) {
    notFound();
  }

  return (
    <>
      <RoleLock />
      <PlayerApp
        roleId={requestedRoleId}
        roleData={roleData}
        privateCard={privateCard}
        mode={mode}
      />
    </>
  );
}
