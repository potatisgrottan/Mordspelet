// Public metadata for roles - safe to import into client components.
import type { RoleId } from "./types";

export interface PublicRoleMeta {
  id: RoleId;
  slug: string;
  name: string;
  title: string;
  family: boolean;
  memberCount: number;
  adultCandidate: string;
  portrait: string;
}

export const BJALLERHOLM_ROLES: readonly PublicRoleMeta[] = [
  {
    id: "role-01",
    slug: "julknas",
    name: "Familjen Julknas",
    title: "Leksaksmakarna",
    family: true,
    memberCount: 2,
    adultCandidate: "Agda Julknas",
    portrait: "/api/game/live/assets/portrait/agda-julknas",
  },
  {
    id: "role-02",
    slug: "snoslir",
    name: "Familjen Snöslir",
    title: "Slädmästarna",
    family: true,
    memberCount: 2,
    adultCandidate: "Balthazar Snöslir",
    portrait: "/api/game/live/assets/portrait/balthazar-snoslir",
  },
  {
    id: "role-03",
    slug: "degbuk",
    name: "Familjen Degbuk",
    title: "Pepparkaksbagarna",
    family: true,
    memberCount: 3,
    adultCandidate: "Konrad Degbuk",
    portrait: "/api/game/live/assets/portrait/konrad-degbuk",
  },
  {
    id: "role-04",
    slug: "brevsnok",
    name: "Familjen Brevsnok",
    title: "Julpostmästarna",
    family: true,
    memberCount: 3,
    adultCandidate: "Hildur Brevsnok",
    portrait: "/api/game/live/assets/portrait/hildur-brevsnok",
  },
  {
    id: "role-05",
    slug: "ester",
    name: "Ester Paketsnöre",
    title: "Paketmästarinna",
    family: false,
    memberCount: 1,
    adultCandidate: "Ester Paketsnöre",
    portrait: "/api/game/live/assets/portrait/ester-paketsnore",
  },
  {
    id: "role-06",
    slug: "sigvard",
    name: "Sigvard Myntsnål",
    title: "Julfinansiär",
    family: false,
    memberCount: 1,
    adultCandidate: "Sigvard Myntsnål",
    portrait: "/api/game/live/assets/portrait/sigvard-myntsnal",
  },
  {
    id: "role-07",
    slug: "eleonora",
    name: "Eleonora Guldgröt",
    title: "Gröt- och Mandelmästarinna",
    family: false,
    memberCount: 1,
    adultCandidate: "Eleonora Guldgröt",
    portrait: "/api/game/live/assets/portrait/eleonora-guldgrot",
  },
  {
    id: "role-08",
    slug: "herbert",
    name: "Herbert Språkman",
    title: "Kanslist och Julrimmare",
    family: false,
    memberCount: 1,
    adultCandidate: "Herbert Språkman",
    portrait: "/api/game/live/assets/portrait/herbert-sprakman",
  },
  {
    id: "role-09",
    slug: "alexis",
    name: "Alexis Bjällerknorr",
    title: "Hovleverantör av Speldosor",
    family: false,
    memberCount: 1,
    adultCandidate: "Alexis Bjällerknorr",
    portrait: "/api/game/live/assets/portrait/alexis-bjallerknorr",
  },
  {
    id: "role-10",
    slug: "beata",
    name: "Beata von Julstjärna",
    title: "Societetsdam & Julgranskonnässör",
    family: false,
    memberCount: 1,
    adultCandidate: "Beata von Julstjärna",
    portrait: "/api/game/live/assets/portrait/beata-von-julstjarna",
  },
  {
    id: "role-11",
    slug: "ottilia",
    name: "Ottilia Skvallersparv",
    title: "Redaktör för Bjällerholms Allehanda",
    family: false,
    memberCount: 1,
    adultCandidate: "Ottilia Skvallersparv",
    portrait: "/api/game/live/assets/portrait/ottilia-skvallersparv",
  },
  {
    id: "role-12",
    slug: "gottfrid",
    name: "Gottfrid Nyckelknippa",
    title: "Godsförvaltare",
    family: false,
    memberCount: 1,
    adultCandidate: "Gottfrid Nyckelknippa",
    portrait: "/api/game/live/assets/portrait/gottfrid-nyckelknippa",
  },
  {
    id: "role-13",
    slug: "hilma",
    name: "Hilma Dammvippa",
    title: "Oldfru",
    family: false,
    memberCount: 1,
    adultCandidate: "Hilma Dammvippa",
    portrait: "/api/game/live/assets/portrait/hilma-dammvippa",
  },
] as const;

export type RoleSlug = (typeof BJALLERHOLM_ROLES)[number]["slug"];

export function normalizeToRoleId(param: string): RoleId | null {
  const clean = param.trim().toLowerCase();
  if (/^role-(0[1-9]|1[0-3])$/.test(clean)) return clean as RoleId;

  const found = BJALLERHOLM_ROLES.find(
    (r) =>
      r.slug === clean ||
      clean.includes(r.slug) ||
      r.id === clean
  );
  return found ? found.id : null;
}

export function isRoleSlug(value: string): boolean {
  return normalizeToRoleId(value) !== null;
}

export function findPublicRole(slugOrId: string): PublicRoleMeta | undefined {
  const roleId = normalizeToRoleId(slugOrId);
  if (!roleId) return undefined;
  return BJALLERHOLM_ROLES.find((r) => r.id === roleId);
}
