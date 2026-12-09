// Shared vocabulary for every domain type: time, IDs and the closed sets of strings
// that the documents store.

/**
 * A moment in time, as epoch milliseconds (UTC).
 *
 * The engine imports no Firebase (non-negotiable 2), so it cannot speak in Firestore
 * Timestamps. The data layer (P3.1) converts Timestamp and Realtime Database server
 * time to and from this at the boundary, and that is the only place the conversion
 * should ever happen.
 */
export type Instant = number;

// IDs are plain strings. The aliases carry intent without adding friction at the
// Firestore boundary, where every ID arrives as a string anyway.
export type PlayerId = string;
export type TemplateId = string;
export type TournamentId = string;
export type CategoryId = string;
export type StageId = string;
export type RegistrationId = string;
export type EntryId = string;
export type GroupId = string;
export type MatchId = string;
export type AuditLogId = string;
/** Court IDs are strings ("1", "2") because they appear in Realtime Database paths. */
export type CourtId = string;
/** Lower-case email; also the document ID in the admins collection. */
export type AdminEmail = string;
/** The anonymous auth user ID of a referee's device. */
export type DeviceId = string;

/** A game score as [side A, side B]. */
export type ScorePair = readonly [number, number];

/** Which side of a match: A or B. */
export const MATCH_SIDES = ['A', 'B'] as const;
export type MatchSide = (typeof MATCH_SIDES)[number];

export const GENDERS = ['M', 'F', 'X'] as const;
/** X means prefer not to say. */
export type Gender = (typeof GENDERS)[number];

export const LEVELS = ['A', 'B', 'C', 'D'] as const;
export type Level = (typeof LEVELS)[number];

export const LANGUAGES = ['en', 'ta'] as const;
export type Language = (typeof LANGUAGES)[number];

export const TOURNAMENT_STATUSES = [
  'draft',
  'registration',
  'draw',
  'running',
  'completed',
] as const;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];

export const CATEGORY_KINDS = ['singles', 'doubles'] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

export const GENDER_RULES = ['open', 'men', 'women', 'mixed'] as const;
/** mixed requires one M and one F. */
export type GenderRule = (typeof GENDER_RULES)[number];

export const CATEGORY_STATUSES = ['open', 'locked', 'running', 'completed'] as const;
export type CategoryStatus = (typeof CATEGORY_STATUSES)[number];

export const REGISTRATION_STATUSES = ['pending', 'approved', 'rejected', 'waitlist'] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const ENTRY_STATUSES = ['active', 'withdrawn'] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

export const GROUP_STATUSES = ['draft', 'locked', 'finalized'] as const;
/** finalized is what lets knockout group-rank references resolve. */
export type GroupStatus = (typeof GROUP_STATUSES)[number];

export const MATCH_STATUSES = [
  'scheduled',
  'live',
  'done',
  'walkover',
  'retired',
  'cancelled',
] as const;
/** "Playable" is derived by the engine, never stored. */
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const LIVE_STATUSES = ['idle', 'live', 'done'] as const;
export type LiveStatus = (typeof LIVE_STATUSES)[number];

export const AUDIT_ROLES = ['owner', 'admin', 'referee'] as const;
export type AuditRole = (typeof AUDIT_ROLES)[number];

export const AUDIT_ACTIONS = [
  'finish',
  'walkover',
  'retired',
  'correct',
  'lock',
  'unlock',
  // A referee starting a match.
  'start',
  // An admin starting the whole tournament. Kept distinct from 'start' so the audit log
  // does not read as though a referee started the entire event.
  'tournamentStart',
  // An admin changing the setup (name, date, venue, window), and an owner deleting one.
  'tournamentEdit',
  'tournamentDelete',
  'reassign',
  'pinRotate',
  'drawLock',
  'formatSet',
  'groupFinalize',
  'merge',
  'adminAdd',
  'adminRemove',
  'conflict',
  'close',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/**
 * Narrows an unknown value to one of a closed set.
 *
 * Used when decoding Firestore documents (P3.1) and when validating imported template
 * JSON (P2.11), where a string from outside the app must be checked before it is
 * treated as one of these unions.
 */
export function isOneOf<const T extends readonly string[]>(
  allowed: T,
  value: unknown,
): value is T[number] {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}
