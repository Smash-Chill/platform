import type { CSSProperties } from 'react';
import type { Champion } from '../data/bracketView.ts';
import { useT } from '../i18n/index.tsx';

/**
 * The champions, shown properly. Two forms of one idea:
 *
 * - `stage`: fills its parent (the TV board once the finals are over): a gold-lit panel
 *   with falling confetti, a trophy, the winners' names in shimmering gold and the score of
 *   the final. Sized from its own box (container query units), so it fills a TV or a laptop
 *   alike.
 * - `banner`: a slim gold card for the top of the public bracket page.
 *
 * All motion is CSS and is switched off for anyone who has asked for less movement.
 */

const COLORS = ['#fde68a', '#fbbf24', '#f87171', '#60a5fa', '#34d399', '#c4b5fd', '#ffffff'];

/** Deterministic confetti: no random numbers during render, so it never jumps on re-render. */
const CONFETTI = Array.from({ length: 30 }, (_, index) => ({
  left: (index * 37 + 11) % 100,
  delay: ((index * 53) % 70) / 10,
  duration: 6 + ((index * 17) % 50) / 10,
  drift: ((index * 29) % 21) - 10,
  color: COLORS[index % COLORS.length] ?? '#fde68a',
  size: 0.8 + ((index * 7) % 6) / 10,
}));

export function Trophy({ className = '' }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 120 130" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="snc-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.45" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#b7791f" />
        </linearGradient>
      </defs>
      <path d="M30 12h60v32c0 20-13 34-30 34S30 64 30 44V12Z" fill="url(#snc-gold)" />
      <path d="M30 22H12c0 22 8 34 22 38M90 22h18c0 22-8 34-22 38" fill="none" stroke="url(#snc-gold)" strokeWidth="8" strokeLinecap="round" />
      <path d="M54 78h12v18H54z" fill="url(#snc-gold)" />
      <path d="M38 96h44l6 22H32z" fill="url(#snc-gold)" />
      <path d="M26 118h68v8H26z" fill="#92400e" opacity="0.85" />
      <path d="M44 20c0 26 6 40 16 46" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function ChampionShowcase({
  champion,
  category,
  variant,
}: {
  readonly champion: Champion;
  readonly category: string;
  readonly variant: 'stage' | 'banner';
}) {
  const t = useT();

  if (variant === 'banner') {
    return (
      <section className="champion-banner flex items-center gap-4 rounded-2xl px-4 py-3 sm:px-6 sm:py-4">
        <Trophy className="h-14 w-auto shrink-0 sm:h-16" />
        <div className="min-w-0">
          <p className="text-[0.7rem] font-extrabold uppercase tracking-[0.2em] text-[#b7791f]">
            {t('bracket.champions')} · {category}
          </p>
          <p className="mt-0.5 text-[clamp(1.15rem,4vw,1.6rem)] font-black leading-tight tracking-tight">{champion.name}</p>
          <p className="mt-0.5 text-sm text-muted">
            {t('bracket.runnerUp')}: {champion.runnerUp}
            {champion.score !== '' && <span className="tabular"> · {champion.score}</span>}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="champion-stage tv-cell relative isolate h-full overflow-hidden rounded-[1.8vh] text-white">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
        {CONFETTI.map((piece, index) => (
          <span
            key={index}
            className="confetti-piece"
            style={
              {
                left: `${String(piece.left)}%`,
                animationDelay: `${String(piece.delay)}s`,
                animationDuration: `${String(piece.duration)}s`,
                background: piece.color,
                width: `${String(piece.size)}cqmin`,
                height: `${String(piece.size * 1.8)}cqmin`,
                '--drift': `${String(piece.drift)}cqw`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className="flex h-full flex-col items-center justify-center px-[4cqw] text-center">
        <p className="font-extrabold uppercase text-[#fbbf24]" style={{ fontSize: 'min(4.6cqh, 2.2cqw)', letterSpacing: '0.34em' }}>
          {category} · {t('bracket.champions')}
        </p>

        <Trophy className="champion-trophy mt-[2cqh]" />

        <h2
          className="gold-text mt-[2cqh] max-w-full font-black leading-[1.05] tracking-tight"
          style={{ fontSize: 'min(11cqh, 6.4cqw)' }}
        >
          {champion.name}
        </h2>

        <p className="mt-[2.4cqh] text-white/80" style={{ fontSize: 'min(4.8cqh, 2.6cqw)' }}>
          {t('bracket.defeated', { name: champion.runnerUp })}
        </p>
        {champion.score !== '' && (
          <p className="tabular mt-[0.8cqh] font-bold text-[#fde68a]" style={{ fontSize: 'min(5.2cqh, 2.8cqw)' }}>
            {champion.score}
          </p>
        )}

        {champion.thirdPlace !== null && (
          <p
            className="mt-[3cqh] rounded-full border border-[#b45309]/70 bg-[#b45309]/25 px-[1.6em] py-[0.35em] font-semibold text-[#fdba74]"
            style={{ fontSize: 'min(3.8cqh, 2cqw)' }}
          >
            {t('bracket.thirdPlace')} · {champion.thirdPlace}
          </p>
        )}
      </div>
    </section>
  );
}
