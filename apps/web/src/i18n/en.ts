// English is the source of truth for the key set. `TranslationKey` is derived from this
// object, so when Tamil arrives in P6.12 a missing or misspelled key is a compile error
// rather than a blank space on a TV at an event.
//
// Keys are grouped by screen and read as `area.screen.thing`. Interpolation uses
// {braces}: t('ref.court.title', { court: '3' }).

export const en = {
  // Shared
  'app.name': 'Smash and Chill',
  'app.tagline': 'Badminton in Chennai',
  'shell.placeholder': 'This screen is not built yet.',
  'shell.plannedIn': 'Planned in {task}.',
  'shell.routeParams': 'Route parameters',
  'shell.noRouteParams': 'This route takes no parameters.',
  'error.title': 'Something went wrong',
  'error.body': 'The screen could not be displayed. Reloading usually fixes it.',
  'error.reload': 'Reload',
  'notFound.title': 'Page not found',
  'notFound.body': 'That link does not match any page.',
  'notFound.home': 'Go to the club home page',
  'nav.skipToContent': 'Skip to content',

  // Public
  'public.home.title': 'Smash and Chill',
  'public.tournament.title': 'Tournament',
  'public.register.title': 'Register',
  'public.fixtures.title': 'Fixtures and results',
  'public.standings.title': 'Group standings',
  'public.bracket.title': 'Knockout bracket',
  'public.qr.title': 'QR sheet',
  'public.player.title': 'Player profile',

  // TV board
  'tv.board.title': 'Live board',

  // Referee
  'ref.claim.title': 'Choose a court',
  'ref.claim.tournament': 'Tournament',
  'ref.claim.chooseTournament': 'Choose a tournament',
  'ref.claim.noTournaments': 'No tournament is running right now. Ask an admin to start one.',
  'ref.claim.court': 'Court',
  'ref.claim.pin': 'Court PIN',
  'ref.claim.pinFormat': 'The PIN is the six digits on the court card.',
  'ref.claim.name': 'Your name',
  'ref.claim.nameWhy': 'Shown to admins so they know who scored a match.',
  'ref.claim.nameRequired': 'Please type your name.',
  'ref.claim.claim': 'Claim this court',
  'ref.claim.claiming': 'Claiming...',
  'ref.claim.wrongPin': 'That PIN is not right for this court. Check the court card, or ask an admin to read it out.',
  'ref.claim.offline': 'Connect to claim a court. Scoring works offline after that.',
  'ref.claim.failed': 'Could not claim the court. Try again in a moment.',
  'ref.court.title': 'Court',
  'ref.court.loading': 'Loading the queue...',
  'ref.court.online': 'Connected',
  'ref.court.offlineBadge': 'Offline',
  'ref.court.inProgress': 'In progress',
  'ref.court.scoringNext': 'Scoring opens here next.',
  'ref.court.nextMatch': 'Next match',
  'ref.court.startNext': 'Starting a match comes next.',
  'ref.court.nothingPlayable': 'Nothing on this court can start yet. The reasons are below.',
  'ref.court.emptyQueue': 'No matches are queued on this court yet.',
  'ref.court.waiting': 'Waiting on',
  'ref.court.upNext': 'Up next',
  'ref.court.changeCourt': 'Change court',

  // Admin
  'admin.dashboard.title': 'Admin dashboard',
  'admin.team.title': 'Team',
  'admin.templates.title': 'Formats',
  'admin.players.title': 'Players',
  'admin.tournamentNew.title': 'New tournament',
  'admin.entries.title': 'Entries',
  'admin.draw.title': 'Draw',
  'admin.control.title': 'Control',
  'admin.close.title': 'Close tournament',
  'admin.export.title': 'Export',
} as const;
