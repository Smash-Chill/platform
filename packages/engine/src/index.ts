// Public surface of the engine package.
//
// Everything here is pure, deterministic TypeScript with no Firebase imports, so the
// app, the TV board, the referee screen and the backup scripts all share one
// implementation of the rules. Anything random takes a seed.
//
// P1.3 adds the domain types from DATA_MODEL.md; the behaviour in ENGINE.md arrives in
// Phase 2, section by section.

export * from './types/common.ts';
export * from './types/stage.ts';
export * from './types/firestore.ts';
export * from './types/realtime.ts';
export * from './paths.ts';

// Behaviour (ENGINE.md), section by section through Phase 2.
export * from './random.ts';
export * from './scoring.ts';
export * from './fixtures.ts';
export * from './draw.ts';
export * from './rating.ts';
export * from './standings.ts';
export * from './qualification.ts';
export * from './bracket.ts';
export * from './bracketLayout.ts';
export * from './doomsday.ts';
export * from './resolver.ts';
export * from './tournamentState.ts';
export * from './queue.ts';
export * from './conflicts.ts';
export * from './format.ts';
export * from './templates.ts';
export * from './claim.ts';
export * from './owners.ts';
