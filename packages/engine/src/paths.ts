// Collection names and document paths (DATA_MODEL.md sections 1 to 3).
//
// Plain strings with no Firebase import, so the app, the seed script and the backup and
// restore scripts all name a document the same way. A path spelled by hand in two places
// is a path that will disagree in one of them.
//
// Everything under a tournament is a subcollection of it, as DATA_MODEL.md section 2
// sets out: that keeps a listener scoped to one tournament, which is what the read
// budget depends on (section 6, D-02).

import type {
  AdminEmail,
  CategoryId,
  CourtId,
  EntryId,
  GroupId,
  MatchId,
  PlayerId,
  RegistrationId,
  TemplateId,
  TournamentId,
} from './types/common.ts';

export const collections = {
  admins: 'admins',
  players: 'players',
  playerPrivate: 'playerPrivate',
  playerPhones: 'playerPhones',
  templates: 'templates',
  announcements: 'announcements',
  tournaments: 'tournaments',
  // Subcollections of a tournament.
  categories: 'categories',
  registrations: 'registrations',
  entries: 'entries',
  groups: 'groups',
  matches: 'matches',
  courtSecrets: 'courtSecrets',
  courtClaims: 'courtClaims',
  auditLog: 'auditLog',
} as const;

export type CollectionName = (typeof collections)[keyof typeof collections];

/** Admin document IDs are the lower-case email, so the ID and the field always agree. */
export function adminId(email: AdminEmail): string {
  return email.toLowerCase();
}

/**
 * Normalizes a mobile number for the phone index: digits only, with the Indian country
 * code when none is given. The index is admin-only (D-10) and this is the only place
 * that decides what counts as the same number.
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  return `+${digits}`;
}

const tournament = (tournamentId: TournamentId): string =>
  `${collections.tournaments}/${tournamentId}`;

/** Document paths. */
export const docPaths = {
  admin: (email: AdminEmail): string => `${collections.admins}/${adminId(email)}`,
  player: (playerId: PlayerId): string => `${collections.players}/${playerId}`,
  playerPrivate: (playerId: PlayerId): string => `${collections.playerPrivate}/${playerId}`,
  playerPhone: (phone: string): string =>
    `${collections.playerPhones}/${normalizePhone(phone)}`,
  template: (templateId: TemplateId): string => `${collections.templates}/${templateId}`,
  announcement: (announcementId: string): string =>
    `${collections.announcements}/${announcementId}`,
  tournament,
  category: (tournamentId: TournamentId, categoryId: CategoryId): string =>
    `${tournament(tournamentId)}/${collections.categories}/${categoryId}`,
  registration: (tournamentId: TournamentId, registrationId: RegistrationId): string =>
    `${tournament(tournamentId)}/${collections.registrations}/${registrationId}`,
  entry: (tournamentId: TournamentId, entryId: EntryId): string =>
    `${tournament(tournamentId)}/${collections.entries}/${entryId}`,
  group: (tournamentId: TournamentId, groupId: GroupId): string =>
    `${tournament(tournamentId)}/${collections.groups}/${groupId}`,
  match: (tournamentId: TournamentId, matchId: MatchId): string =>
    `${tournament(tournamentId)}/${collections.matches}/${matchId}`,
  courtSecret: (tournamentId: TournamentId, courtId: CourtId): string =>
    `${tournament(tournamentId)}/${collections.courtSecrets}/${courtId}`,
  courtClaim: (tournamentId: TournamentId, courtId: CourtId): string =>
    `${tournament(tournamentId)}/${collections.courtClaims}/${courtId}`,
  auditEntry: (tournamentId: TournamentId, logId: string): string =>
    `${tournament(tournamentId)}/${collections.auditLog}/${logId}`,
} as const;

/** Collection paths, for queries and listeners. */
export const collectionPaths = {
  admins: (): string => collections.admins,
  players: (): string => collections.players,
  playerPrivate: (): string => collections.playerPrivate,
  playerPhones: (): string => collections.playerPhones,
  templates: (): string => collections.templates,
  announcements: (): string => collections.announcements,
  tournaments: (): string => collections.tournaments,
  categories: (tournamentId: TournamentId): string =>
    `${tournament(tournamentId)}/${collections.categories}`,
  registrations: (tournamentId: TournamentId): string =>
    `${tournament(tournamentId)}/${collections.registrations}`,
  entries: (tournamentId: TournamentId): string =>
    `${tournament(tournamentId)}/${collections.entries}`,
  groups: (tournamentId: TournamentId): string =>
    `${tournament(tournamentId)}/${collections.groups}`,
  matches: (tournamentId: TournamentId): string =>
    `${tournament(tournamentId)}/${collections.matches}`,
  courtSecrets: (tournamentId: TournamentId): string =>
    `${tournament(tournamentId)}/${collections.courtSecrets}`,
  courtClaims: (tournamentId: TournamentId): string =>
    `${tournament(tournamentId)}/${collections.courtClaims}`,
  auditLog: (tournamentId: TournamentId): string =>
    `${tournament(tournamentId)}/${collections.auditLog}`,
} as const;
