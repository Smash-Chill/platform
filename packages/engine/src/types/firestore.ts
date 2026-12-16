// Firestore document shapes (DATA_MODEL.md sections 1 and 2).
//
// Each type describes a document's fields only; the document ID is held by the caller
// and is not repeated inside, except where the spec stores it as a field too
// (admins.email).
//
// Every type carries updatedAt, as DATA_MODEL.md section 1 requires, except AuditEntry
// (append-only, carries at) and CourtClaim (replaced wholesale, carries claimedAt).

import type {
  AdminEmail,
  AuditAction,
  AuditRole,
  CategoryId,
  CategoryKind,
  CategoryStatus,
  CourtId,
  DeviceId,
  EntryId,
  EntryStatus,
  Gender,
  GenderRule,
  GroupId,
  GroupStatus,
  Instant,
  Language,
  Level,
  MatchId,
  MatchSide,
  MatchStatus,
  PlayerId,
  RegistrationStatus,
  ScorePair,
  StageId,
  TournamentStatus,
} from './common.ts';
import type { ScoringRules, StageConfig } from './stage.ts';

/** admins/{email}, written by owners only. */
export interface Admin {
  readonly email: AdminEmail;
  readonly name: string;
  /** Removing an admin sets this to false so the audit history stays readable. */
  readonly active: boolean;
  readonly addedBy: AdminEmail;
  readonly addedAt: Instant;
  readonly updatedAt: Instant;
}

export interface PlayerStats {
  readonly played: number;
  readonly won: number;
  readonly titles: number;
  readonly tournaments: number;
}

/** players/{playerId}, public read, admin write. IDs are random (D-10). */
export interface Player {
  readonly displayName: string;
  readonly gender: Gender;
  readonly level: Level;
  readonly rating: number;
  /** Rated matches played; drives the rating K factor. */
  readonly ratingMatches: number;
  readonly side?: string;
  /** False hides the profile page only; results stay public (D-11). */
  readonly publicProfile: boolean;
  /** Recalculated when a tournament closes. */
  readonly stats: PlayerStats;
  /** Set when this player was merged into another; pages follow the pointer. */
  readonly mergedInto?: PlayerId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

/** playerPrivate/{playerId}. Admin only, never public, never exported (D-13). */
export interface PlayerPrivate {
  /** International format, for example +91 then 10 digits. */
  readonly phone: string;
  readonly dateOfBirth?: string;
  readonly consentAt: Instant;
  readonly notes?: string;
  readonly updatedAt: Instant;
}

/** playerPhones/{normalizedPhone}. Admin-only index for duplicate detection. */
export interface PlayerPhone {
  readonly playerId: PlayerId;
  readonly updatedAt: Instant;
}

/**
 * announcements/{announcementId}: short club notices on the front page.
 *
 * Public read, admin write. There is no file storage on the Spark plan, so an image is a
 * link out rather than an upload, and the rules cap the title and body so one bad paste
 * cannot bloat the page every visitor loads.
 */
export interface Announcement {
  readonly title: string;
  readonly body: string;
  /** Shown first, for the thing that matters this week. */
  readonly pinned: boolean;
  /** Optional link out, for example to the club's Instagram post. */
  readonly link?: string;
  readonly createdBy: AdminEmail;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

/** tournaments/{tournamentId}, public read, admin write. */
export interface Tournament {
  readonly name: string;
  readonly slug: string;
  readonly date: string;
  readonly venue: string;
  readonly status: TournamentStatus;
  readonly registrationOpensAt: Instant;
  readonly registrationClosesAt: Instant;
  readonly courts: readonly CourtId[];
  readonly sides: readonly string[];
  /** Rotated on the TV footer. */
  readonly footerMessages: readonly string[];
  readonly languages: readonly Language[];
  readonly createdBy: AdminEmail;
  /** Checked on admin edits. */
  readonly version: number;
  readonly updatedAt: Instant;
}

/** categories/{categoryId} under a tournament. */
export interface Category {
  readonly name: string;
  readonly kind: CategoryKind;
  readonly genderRule: GenderRule;
  readonly levelRule?: readonly Level[];
  readonly maxEntries?: number;
  readonly stages: readonly StageConfig[];
  readonly status: CategoryStatus;
  readonly updatedAt: Instant;
}

/** One person on a registration form. Phone is private (non-negotiable 8). */
export interface RegistrationPlayer {
  readonly name: string;
  readonly phone: string;
  readonly gender: Gender;
  readonly level: Level;
}

/** registrations/{registrationId}. Public create only while the window is open. */
export interface Registration {
  readonly categoryId: CategoryId;
  /** One player for singles, two for doubles. */
  readonly players: readonly RegistrationPlayer[];
  readonly side?: string;
  /** Doubles only. */
  readonly needsPartner: boolean;
  /** Maximum 200 characters. */
  readonly note?: string;
  /** Must be true; the rules reject anything else. */
  readonly consent: true;
  readonly status: RegistrationStatus;
  readonly feePaid: boolean;
  readonly feeReference: string;
  /** Filled in by an admin during review. */
  readonly matchedPlayerIds: readonly PlayerId[];
  /**
   * The entry this registration became, once it has one.
   *
   * Someone who registers alone for a doubles category is approved without an entry:
   * there is no pair yet. An admin pairs two such registrations later, which creates one
   * entry and records its ID on both. Absent means "approved, still waiting".
   */
  readonly entryId?: EntryId;
  readonly reviewedBy: AdminEmail | '';
  /** Must equal the server time on create. */
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

/** entries/{entryId}. One player for singles, one pair for doubles. */
export interface Entry {
  readonly categoryId: CategoryId;
  readonly playerIds: readonly PlayerId[];
  /** Copied for display, for example two names joined by an ampersand. */
  readonly displayName: string;
  readonly side?: string;
  /** Rating snapshot at draw time; the average for a pair. */
  readonly strength: number;
  readonly seed?: number;
  readonly groupId?: GroupId;
  readonly status: EntryStatus;
  readonly updatedAt: Instant;
}

/** groups/{groupId}. */
export interface Group {
  readonly categoryId: CategoryId;
  readonly stageId: StageId;
  /** For example A1. */
  readonly name: string;
  readonly entryIds: readonly EntryId[];
  /** Reproduces the draw proposal; the draw is seeded, never ad-hoc random. */
  readonly drawSeed: number;
  readonly status: GroupStatus;
  /** Final order chosen by an admin, set only when a tie needed a human decision. */
  readonly tieDecisions?: readonly EntryId[];
  readonly finalizedBy?: AdminEmail;
  readonly finalizedAt?: Instant;
  readonly version: number;
  readonly updatedAt: Instant;
}

/**
 * Where a knockout match's side comes from (D-06). Screens resolve these from results,
 * so a corrected result fixes the whole bracket and no winner is ever copied into
 * another document (non-negotiable 5).
 */
export type SlotRef =
  /** A fixed entry: league and group matches. */
  | { readonly type: 'entry'; readonly entryId: EntryId }
  /** The entry at this rank once the group is finalized. */
  | { readonly type: 'groupRank'; readonly groupId: GroupId; readonly rank: number }
  /** The qualifier with this overall seed once every group in the stage is finalized. */
  | { readonly type: 'seedRank'; readonly stageId: StageId; readonly seed: number }
  | { readonly type: 'winnerOf'; readonly matchId: MatchId }
  /** Used by the third-place match. */
  | { readonly type: 'loserOf'; readonly matchId: MatchId }
  /**
   * The losing side with the smallest margin of defeat across these matches, once all of
   * them are decided. A tie goes to the side that ranked higher in `stageId`'s seed order.
   */
  | {
      readonly type: 'bestLoserOf';
      readonly matchIds: readonly MatchId[];
      readonly stageId: StageId;
    }
  /** No opponent; the other slot advances. */
  | { readonly type: 'bye' };

export interface MatchResult {
  readonly games: readonly ScorePair[];
  readonly winner: MatchSide;
  /** For example a retirement reason. */
  readonly reason: string;
  /** Compressed point sequence, replayable by the engine (ENGINE.md section 1). */
  readonly history: string;
}

/** matches/{matchId}. Referees may update only as SECURITY.md describes. */
export interface Match {
  /** Display number, unique within the tournament. */
  readonly number: number;
  readonly categoryId: CategoryId;
  readonly stageId: StageId;
  /** Empty for knockout matches. */
  readonly groupId: GroupId | '';
  readonly round: number;
  /** For example Round 2, QF, SF, Final, 3rd place. */
  readonly roundName: string;
  readonly bracketPosition?: number;
  readonly courtId: CourtId;
  /** Order within that court's queue. */
  readonly queueOrder: number;
  readonly slotA: SlotRef;
  readonly slotB: SlotRef;
  /** Recorded at Start: who actually played, so history is fixed (D-06). */
  readonly playedEntryA?: EntryId;
  readonly playedEntryB?: EntryId;
  /** Snapshotted at draw lock (non-negotiable 7). */
  readonly rules: ScoringRules;
  readonly status: MatchStatus;
  readonly result?: MatchResult;
  /** A locked match rejects referee writes (D-07). */
  readonly locked: boolean;
  /** Every write increases this by exactly one. */
  readonly version: number;
  /** From the court claim. */
  readonly refereeName: string;
  /** Device ID or admin email. */
  readonly declaredBy: string;
  readonly startedAt?: Instant;
  readonly finishedAt?: Instant;
  readonly updatedAt: Instant;
}

/** courtSecrets/{courtId}. Admin only. */
export interface CourtSecret {
  /** Six digits. */
  readonly pin: string;
  readonly rotatedBy: AdminEmail;
  readonly rotatedAt: Instant;
  readonly updatedAt: Instant;
}

/**
 * courtClaims/{courtId}. One per court, replaced by the newest valid claim (D-08).
 * No updatedAt: the document is written whole, never patched.
 */
export interface CourtClaim {
  readonly deviceId: DeviceId;
  /** Must equal the court secret. */
  readonly pin: string;
  /** 1 to 40 characters. */
  readonly refereeName: string;
  /** Must equal the server time. */
  readonly claimedAt: Instant;
}

/**
 * auditLog/{logId}. Append only: nobody can edit or delete, so no updatedAt.
 * The before and after snapshots must never contain phone numbers (non-negotiable 8).
 */
export interface AuditEntry {
  readonly at: Instant;
  /** Admin email or referee device ID. */
  readonly by: string;
  /** Admin name or referee name. */
  readonly byName: string;
  readonly role: AuditRole;
  readonly action: AuditAction;
  readonly courtId?: CourtId;
  readonly matchId?: MatchId;
  readonly targetId?: string;
  readonly before?: Readonly<Record<string, unknown>>;
  readonly after?: Readonly<Record<string, unknown>>;
  readonly reason?: string;
}
