import "server-only";
import fs from "node:fs";
import path from "node:path";
import type {
  RoleId,
  ClueId,
  RoleCatalogueItem,
  CandidateItem,
  ClueIndexItem,
  ClueDetail,
  PrivateRoleCard,
} from "../types.ts";

// Absolute path to protected game assets
const SERVER_DATA_DIR = path.resolve(process.cwd(), "spelunderlag/server");

function readJson<T>(relativePath: string): T {
  const fullPath = path.join(SERVER_DATA_DIR, relativePath);
  return JSON.parse(fs.readFileSync(fullPath, "utf-8")) as T;
}

// Cached structures
const rolesCatalogue = readJson<RoleCatalogueItem[]>("catalogue/data/roles.json");
const candidates = readJson<CandidateItem[]>("catalogue/data/candidates.json");
const hostData = readJson<{ id: string; name: string; realName: string; title: string; portrait: string }>("catalogue/data/host.json");
const rulesData = readJson<{ text: string }>("catalogue/data/rules.json");
const cluesIndex = readJson<ClueIndexItem[]>("clues/index.json");
const facitData = readJson<{
  correctCandidateIds: RoleId[];
  scoring: Record<string, string>;
  timeline: string;
  evidenceChains: string;
  finalScript: string;
  portraits: string[];
}>("gm/facit.json");
const manusData = readJson<{ page: number; text: string }[]>("gm/manus.json");

// Private role cards cache
const roleCards = new Map<RoleId, PrivateRoleCard>();
for (const r of rolesCatalogue) {
  const card = readJson<PrivateRoleCard>(`roles/${r.id}.json`);
  roleCards.set(r.id, card);
}

// Clue details cache
const clueDetails = new Map<ClueId, ClueDetail>();
for (const c of cluesIndex) {
  const detail = readJson<ClueDetail>(`clues/${c.id}.json`);
  clueDetails.set(c.id, detail);
}

export function isValidRoleId(id: string): id is RoleId {
  return /^role-(0[1-9]|1[0-3])$/.test(id);
}

export function isValidClueId(id: string): id is ClueId {
  return /^(L(0[1-9]|10)|R0[1-5])$/.test(id);
}

/**
 * Public catalogue of roles.
 * realNames are always included so guests see players' real names in parentheses.
 */
export function getRolesCatalogue(includeRealNames = true): RoleCatalogueItem[] {
  return rolesCatalogue.map((role) => ({
    ...role,
    members: role.members.map((m) => ({
      ...m,
      realName: includeRealNames ? m.realName : m.realName || "",
    })),
  }));
}

export function getCandidates(): CandidateItem[] {
  return candidates;
}

export function getHost(): { id: string; name: string; realName: string; title: string; portrait: string } {
  return hostData;
}

export function getRules(): string {
  return rulesData.text;
}

export function getCluesIndex(): ClueIndexItem[] {
  return cluesIndex;
}

export function getClueDetail(id: ClueId): ClueDetail | null {
  return clueDetails.get(id) || null;
}

export function getPrivateRoleCard(roleId: RoleId): PrivateRoleCard | null {
  return roleCards.get(roleId) || null;
}

export function getFacit() {
  return facitData;
}

export function getManus() {
  return manusData;
}

/**
 * Evaluates accusation against server-only solution:
 * - exact correct set => 'vinst'
 * - non-empty intersection (not exact) => 'oavgjort'
 * - empty intersection => 'förlust'
 */
export function scoreAccusation(choices: RoleId[]): "vinst" | "oavgjort" | "förlust" {
  const correct = new Set(facitData.correctCandidateIds);
  const chosen = new Set(choices);

  if (chosen.size === correct.size && [...chosen].every((c) => correct.has(c))) {
    return "vinst";
  }
  if ([...chosen].some((c) => correct.has(c))) {
    return "oavgjort";
  }
  return "förlust";
}

/**
 * Resolve absolute file path for an asset in spelunderlag/server
 */
export function resolveAssetPath(kind: string, id: string): { filePath: string; contentType: string } | null {
  const root = path.resolve(process.cwd(), "spelunderlag/server");

  if (kind === "portrait") {
    // id could be e.g. "agda-julknas", "ture-julfrid", or roleId e.g. "role-01"
    let safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
    if (safeId.startsWith("role-")) {
      const cand = candidates.find((c) => c.id === safeId);
      if (cand?.characterId) {
        safeId = cand.characterId;
      }
    }
    const file = path.join(root, "catalogue/portraits", `${safeId}.webp`);
    if (fs.existsSync(file)) {
      return { filePath: file, contentType: "image/webp" };
    }
  } else if (kind === "image") {
    const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
    if (safeId === "karta") {
      const file = path.join(root, "catalogue/images/karta.png");
      if (fs.existsSync(file)) return { filePath: file, contentType: "image/png" };
    }
    const file = path.join(root, "catalogue/images", `${safeId}.webp`);
    if (fs.existsSync(file)) {
      return { filePath: file, contentType: "image/webp" };
    }
  } else if (kind === "clue") {
    if (!isValidClueId(id)) return null;
    const file = path.join(root, "clues", `${id}.png`);
    if (fs.existsSync(file)) {
      return { filePath: file, contentType: "image/png" };
    }
  } else if (kind === "gm") {
    const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
    if (safeId === "karta-hemlig") {
      const file = path.join(root, "gm/karta-hemlig.png");
      if (fs.existsSync(file)) return { filePath: file, contentType: "image/png" };
    }
    const file = path.join(root, "gm", `${safeId}.webp`);
    if (fs.existsSync(file)) {
      return { filePath: file, contentType: "image/webp" };
    }
  }

  return null;
}
