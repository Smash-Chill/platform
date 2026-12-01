// Typed access to every Firestore collection (DATA_MODEL.md sections 1 and 2).
//
// Each collection has a converter, so a screen receives engine domain types and never
// handles a raw `DocumentData` or a `Timestamp`. Reads and writes both go through the
// converter, which means the Timestamp boundary (D-19) cannot be forgotten in one place
// and remembered in another.

import {
  collection,
  collectionGroup,
  doc,
  type CollectionReference,
  type DocumentData,
  type DocumentReference,
  type FirestoreDataConverter,
  type Query,
  type QueryDocumentSnapshot,
  type WithFieldValue,
} from 'firebase/firestore';
import {
  adminId,
  collectionPaths,
  collections,
  docPaths,
  type Admin,
  type Announcement,
  type AuditEntry,
  type Category,
  type CourtClaim,
  type CourtSecret,
  type Entry,
  type Group,
  type Match,
  type Player,
  type PlayerPhone,
  type PlayerPrivate,
  type Registration,
  type Template,
  type Tournament,
} from '@snc/engine';
import { db } from '../firebase/app.ts';
import {
  fromInstant,
  scorePairsToStored,
  storedToScorePairs,
  toInstant,
  toOptionalInstant,
  withoutUndefined,
} from './convert.ts';

/** Fields that hold a time, per collection, so one list drives every converter. */
type TimeFields<T> = readonly (keyof T & string)[];

/**
 * Builds a converter that maps the named fields between Timestamp and Instant and passes
 * everything else through. The domain types are the single source of truth for shape
 * (CLAUDE.md conventions), so a converter only has to handle time.
 */
function converterFor<T>(
  required: TimeFields<T>,
  optional: TimeFields<T> = [],
): FirestoreDataConverter<T> {
  return {
    toFirestore(value) {
      const raw: Record<string, unknown> = { ...(value as Record<string, unknown>) };
      for (const field of [...required, ...optional]) {
        const current = raw[field];
        if (typeof current === 'number') raw[field] = fromInstant(current);
      }
      return withoutUndefined(raw) as DocumentData;
    },
    fromFirestore(snapshot: QueryDocumentSnapshot) {
      const raw = { ...snapshot.data() } as Record<string, unknown>;
      for (const field of required) raw[field] = toInstant(raw[field]);
      for (const field of optional) {
        const converted = toOptionalInstant(raw[field]);
        if (converted === undefined) delete raw[field];
        else raw[field] = converted;
      }
      return raw as T;
    },
  };
}

const adminConverter = converterFor<Admin>(['addedAt', 'updatedAt']);
const playerConverter = converterFor<Player>(['createdAt', 'updatedAt']);
const playerPrivateConverter = converterFor<PlayerPrivate>(['consentAt', 'updatedAt']);
const playerPhoneConverter = converterFor<PlayerPhone>(['updatedAt']);
const templateConverter = converterFor<Template>(['updatedAt']);
const announcementConverter = converterFor<Announcement>(['createdAt', 'updatedAt']);
const tournamentConverter = converterFor<Tournament>([
  'registrationOpensAt',
  'registrationClosesAt',
  'updatedAt',
]);
const categoryConverter = converterFor<Category>(['updatedAt']);
const registrationConverter = converterFor<Registration>(['createdAt', 'updatedAt']);
const entryConverter = converterFor<Entry>(['updatedAt']);
const groupConverter = converterFor<Group>(['updatedAt'], ['finalizedAt']);
const matchTimeConverter = converterFor<Match>(['updatedAt'], ['startedAt', 'finishedAt']);

/**
 * The match converter also maps the games in a result, which are stored as {a, b} maps
 * rather than nested arrays (DATA_MODEL.md section 2).
 */
const matchConverter: FirestoreDataConverter<Match> = {
  toFirestore(value) {
    // The converter interface overloads toFirestore for set and for merge; both arrive
    // here, and the time mapping treats them the same way.
    const raw = matchTimeConverter.toFirestore(
      value as WithFieldValue<Match>,
    ) as Record<string, unknown>;
    const result = raw.result as { games?: readonly (readonly [number, number])[] } | undefined;
    if (result?.games !== undefined) {
      raw.result = { ...result, games: scorePairsToStored(result.games) };
    }
    return raw;
  },
  fromFirestore(snapshot, options) {
    const value = matchTimeConverter.fromFirestore(snapshot, options) as Match;
    if (value.result === undefined) return value;
    return { ...value, result: { ...value.result, games: storedToScorePairs(value.result.games) } };
  },
};
const courtSecretConverter = converterFor<CourtSecret>(['rotatedAt', 'updatedAt']);
const courtClaimConverter = converterFor<CourtClaim>(['claimedAt']);
const auditEntryConverter = converterFor<AuditEntry>(['at']);

const typedCollection = <T>(path: string, converter: FirestoreDataConverter<T>) =>
  collection(db, path).withConverter(converter) as CollectionReference<T>;

const typedDoc = <T>(path: string, converter: FirestoreDataConverter<T>) =>
  doc(db, path).withConverter(converter) as DocumentReference<T>;

/** Collection references, typed. */
export const col = {
  admins: (): CollectionReference<Admin> =>
    typedCollection(collectionPaths.admins(), adminConverter),
  players: (): CollectionReference<Player> =>
    typedCollection(collectionPaths.players(), playerConverter),
  playerPrivate: (): CollectionReference<PlayerPrivate> =>
    typedCollection(collectionPaths.playerPrivate(), playerPrivateConverter),
  playerPhones: (): CollectionReference<PlayerPhone> =>
    typedCollection(collectionPaths.playerPhones(), playerPhoneConverter),
  templates: (): CollectionReference<Template> =>
    typedCollection(collectionPaths.templates(), templateConverter),
  announcements: (): CollectionReference<Announcement> =>
    typedCollection(collectionPaths.announcements(), announcementConverter),
  tournaments: (): CollectionReference<Tournament> =>
    typedCollection(collectionPaths.tournaments(), tournamentConverter),
  categories: (tournamentId: string): CollectionReference<Category> =>
    typedCollection(collectionPaths.categories(tournamentId), categoryConverter),
  registrations: (tournamentId: string): CollectionReference<Registration> =>
    typedCollection(collectionPaths.registrations(tournamentId), registrationConverter),
  entries: (tournamentId: string): CollectionReference<Entry> =>
    typedCollection(collectionPaths.entries(tournamentId), entryConverter),
  groups: (tournamentId: string): CollectionReference<Group> =>
    typedCollection(collectionPaths.groups(tournamentId), groupConverter),
  matches: (tournamentId: string): CollectionReference<Match> =>
    typedCollection(collectionPaths.matches(tournamentId), matchConverter),
  courtSecrets: (tournamentId: string): CollectionReference<CourtSecret> =>
    typedCollection(collectionPaths.courtSecrets(tournamentId), courtSecretConverter),
  courtClaims: (tournamentId: string): CollectionReference<CourtClaim> =>
    typedCollection(collectionPaths.courtClaims(tournamentId), courtClaimConverter),
  auditLog: (tournamentId: string): CollectionReference<AuditEntry> =>
    typedCollection(collectionPaths.auditLog(tournamentId), auditEntryConverter),
} as const;

/** Document references, typed. */
export const ref = {
  admin: (email: string): DocumentReference<Admin> =>
    typedDoc(docPaths.admin(email), adminConverter),
  player: (playerId: string): DocumentReference<Player> =>
    typedDoc(docPaths.player(playerId), playerConverter),
  playerPrivate: (playerId: string): DocumentReference<PlayerPrivate> =>
    typedDoc(docPaths.playerPrivate(playerId), playerPrivateConverter),
  playerPhone: (phone: string): DocumentReference<PlayerPhone> =>
    typedDoc(docPaths.playerPhone(phone), playerPhoneConverter),
  template: (templateId: string): DocumentReference<Template> =>
    typedDoc(docPaths.template(templateId), templateConverter),
  announcement: (announcementId: string): DocumentReference<Announcement> =>
    typedDoc(docPaths.announcement(announcementId), announcementConverter),
  tournament: (tournamentId: string): DocumentReference<Tournament> =>
    typedDoc(docPaths.tournament(tournamentId), tournamentConverter),
  category: (tournamentId: string, categoryId: string): DocumentReference<Category> =>
    typedDoc(docPaths.category(tournamentId, categoryId), categoryConverter),
  registration: (tournamentId: string, registrationId: string): DocumentReference<Registration> =>
    typedDoc(docPaths.registration(tournamentId, registrationId), registrationConverter),
  entry: (tournamentId: string, entryId: string): DocumentReference<Entry> =>
    typedDoc(docPaths.entry(tournamentId, entryId), entryConverter),
  group: (tournamentId: string, groupId: string): DocumentReference<Group> =>
    typedDoc(docPaths.group(tournamentId, groupId), groupConverter),
  match: (tournamentId: string, matchId: string): DocumentReference<Match> =>
    typedDoc(docPaths.match(tournamentId, matchId), matchConverter),
  courtSecret: (tournamentId: string, courtId: string): DocumentReference<CourtSecret> =>
    typedDoc(docPaths.courtSecret(tournamentId, courtId), courtSecretConverter),
  courtClaim: (tournamentId: string, courtId: string): DocumentReference<CourtClaim> =>
    typedDoc(docPaths.courtClaim(tournamentId, courtId), courtClaimConverter),
  auditEntry: (tournamentId: string, logId: string): DocumentReference<AuditEntry> =>
    typedDoc(docPaths.auditEntry(tournamentId, logId), auditEntryConverter),
} as const;

/**
 * Matches across every tournament, for the player profile's recent matches.
 *
 * Needs a collection-group index. Public pages must not use this: it would read far
 * outside one tournament and break the read budget (DATA_MODEL.md section 6).
 */
export const allMatchesQuery = (): Query<Match> =>
  collectionGroup(db, collections.matches).withConverter(matchConverter) as Query<Match>;

export { adminId };
