export type GameMode = "live" | "test";

export type RoleId =
  | "role-01"
  | "role-02"
  | "role-03"
  | "role-04"
  | "role-05"
  | "role-06"
  | "role-07"
  | "role-08"
  | "role-09"
  | "role-10"
  | "role-11"
  | "role-12"
  | "role-13";

export type ClueId =
  | "L01"
  | "L02"
  | "L03"
  | "L04"
  | "L05"
  | "L06"
  | "L07"
  | "L08"
  | "L09"
  | "L10"
  | "R01"
  | "R02"
  | "R03"
  | "R04"
  | "R05";

export interface SessionPayload {
  token: string;
  type: "guest" | "player";
  mode: GameMode;
  gameId: string;
  generation: number;
  roleId?: RoleId;
  exp: number;
}

export interface GmSessionPayload {
  type: "gm";
  mode: GameMode;
  gameId: string;
  generation: number;
  exp: number;
}

export interface RoleMember {
  id: string;
  name: string;
  realName: string;
  title: string;
  background: string;
  portrait: string;
  adult: boolean;
}

export interface RoleCatalogueItem {
  id: RoleId;
  name: string;
  title: string;
  family: boolean;
  members: RoleMember[];
  publicIntroduction: string;
}

export interface CandidateItem {
  id: RoleId;
  characterId: string;
  name: string;
  realName: string;
  title: string;
  portrait: string;
}

export interface ClueIndexItem {
  id: ClueId;
  title: string;
  type: "ordinary" | "reserve";
  recommendedAct: number;
}

export interface ClueDetail {
  id: ClueId;
  title: string;
  subtitle?: string;
  type: "ordinary" | "reserve";
  recommendedAct: number;
  text: string;
  originalImage: string;
  sourcePage?: number;
}

export interface RoleCardSection {
  key: string;
  heading: string;
  text: string;
}

export interface PrivateRoleCard {
  roleId: RoleId;
  introduction: string;
  sections: RoleCardSection[];
  sourcePage?: number;
}

export interface GameStateDTO {
  id: string;
  mode: GameMode;
  act: number;
  generation: number;
  revision: number;
  signalTopic: string;
  myRole?: RoleId;
  takenRoles: RoleId[];
  revealedClues: ClueId[];
  activeRound?: {
    id: string;
    roundNo: number;
    kind: "main" | "runoff";
    candidateIds: RoleId[];
    eligibleIds: RoleId[];
    submitted: boolean;
    isEligible: boolean;
  };
  publishedResults?: {
    roundId: string;
    roundNo: number;
    closed: boolean;
    submitted: number;
    eligible: number;
    counts: {
      candidateId: RoleId;
      count: number;
      name?: string;
      realName?: string;
      title?: string;
      portrait?: string;
    }[];
  } | null;
  finalAccusationLocked: boolean;
  finalRevealed: boolean;
  serverTime: string;
}
