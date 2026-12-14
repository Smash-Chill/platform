import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { BracketMatchView, BracketModel, BracketSide } from '../data/bracketView.ts';
import { useT } from '../i18n/index.tsx';
import { MatchKindTag } from './MatchKindTag.tsx';

/**
 * The knockout bracket, drawn: a column per round, each match centred between the two that
 * feed it, with elbow connectors from a match to the one its winner plays in.
 *
 * Everything is placed in one fixed coordinate system (cards are absolutely positioned and
 * the connectors are one SVG behind them), then either left at natural size inside a
 * scrolling box (the web page, where a phone scrolls sideways) or scaled to fit its box
 * (`fit`, the TV, which never scrolls). Colours come from the theme tokens, so the same
 * component is light on the public page and dark inside a TV card.
 *
 * Connectors tell the story: grey until the match has a winner, then solid red, drawn in
 * as the page opens; a connector into a match that is being played right now flows.
 */

const CARD_W = 276;
const HEADER = 24;
const ROW = 34;
const CARD_H = HEADER + ROW * 2;
const SLOT = CARD_H + 28;
const GAP = 68;
const TOP = 40;

export function BracketView({
  model,
  fit = false,
  className = '',
}: {
  readonly model: BracketModel;
  /** Scale to fill the parent instead of scrolling. */
  readonly fit?: boolean;
  readonly className?: string;
}) {
  const { layout, matches } = model;
  const columns = Math.max(1, layout.columns);
  const width = columns * CARD_W + (columns - 1) * GAP;
  const height = TOP + layout.height * SLOT - (SLOT - CARD_H);

  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    if (!fit) return;
    const element = box.current;
    if (element === null) return;
    const measure = () => {
      const { clientWidth, clientHeight } = element;
      if (clientWidth === 0 || clientHeight === 0) return;
      // A margin all round, so the outer rings and glows are not clipped by the box.
      setScale(Math.min((clientWidth - 16) / width, (clientHeight - 16) / height, 1.6));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fit, width, height]);

  const nodeById = new Map(layout.nodes.map((node) => [node.id, node]));
  const position = (id: string) => {
    const node = nodeById.get(id);
    if (node === undefined) return null;
    return { x: node.column * (CARD_W + GAP), top: TOP + node.y * SLOT };
  };

  const headers = Array.from({ length: columns }, (_, column) => {
    const first = layout.nodes.find((node) => node.column === column && !node.thirdPlace);
    return { column, match: first === undefined ? undefined : matches.get(first.id) };
  });

  const drawing = (
    <div className="relative" style={{ width, height }}>
      <svg className="absolute left-0 top-0" width={width} height={height} aria-hidden="true">
        {layout.links.map((link) => {
          const from = position(link.from);
          const to = position(link.to);
          const feeder = matches.get(link.from);
          const child = matches.get(link.to);
          if (from === null || to === null) return null;
          const x1 = from.x + CARD_W;
          const y1 = from.top + CARD_H / 2;
          const x2 = to.x;
          const y2 = to.top + HEADER + ROW * (link.side === 'a' ? 0.5 : 1.5);
          const xm = x1 + GAP / 2;
          const dy = y2 - y1;
          const r = Math.min(12, Math.abs(dy) / 2);
          const sign = dy >= 0 ? 1 : -1;
          const d =
            Math.abs(dy) < 1
              ? `M${String(x1)} ${String(y1)}H${String(x2)}`
              : `M${String(x1)} ${String(y1)}H${String(xm - r)}Q${String(xm)} ${String(y1)} ${String(xm)} ${String(y1 + sign * r)}V${String(y2 - sign * r)}Q${String(xm)} ${String(y2)} ${String(xm + r)} ${String(y2)}H${String(x2)}`;
          const done = feeder?.decided === true;
          const flowing = child?.isLive === true && !done;
          return (
            <g key={`${link.from}-${link.to}`}>
              <path d={d} fill="none" strokeLinecap="round" className="bracket-link" />
              {done && <path d={d} fill="none" strokeLinecap="round" pathLength={1} className="bracket-link-done" />}
              {flowing && <path d={d} fill="none" strokeLinecap="round" className="bracket-link-flow" />}
              <circle cx={x2} cy={y2} r={4} className={done ? 'bracket-dot-done' : 'bracket-dot'} />
            </g>
          );
        })}
      </svg>

      {headers.map(({ column, match }) =>
        match === undefined ? null : (
          <div
            key={column}
            className="absolute flex justify-center"
            style={{ left: column * (CARD_W + GAP), top: 0, width: CARD_W, fontSize: '0.72rem' }}
          >
            <MatchKindTag groupId="" roundName={match.roundName} />
          </div>
        ),
      )}

      {layout.nodes.map((node) => {
        const match = matches.get(node.id);
        const at = position(node.id);
        if (match === undefined || at === null) return null;
        return (
          <div key={node.id} className="absolute" style={{ left: at.x, top: at.top, width: CARD_W, height: CARD_H }}>
            <MatchCard match={match} isFinal={match.roundName === 'Final'} />
          </div>
        );
      })}
    </div>
  );

  if (!fit) {
    return (
      <div className={`overflow-x-auto pb-3 ${className}`}>
        <div style={{ width, minWidth: width }}>{drawing}</div>
      </div>
    );
  }

  return (
    <div ref={box} className={`flex h-full min-h-0 w-full items-center justify-center overflow-hidden ${className}`}>
      <div style={{ width: width * scale, height: height * scale }}>
        <div style={{ transform: `scale(${String(scale)})`, transformOrigin: 'top left' }}>{drawing}</div>
      </div>
    </div>
  );
}

function MatchCard({ match, isFinal }: { readonly match: BracketMatchView; readonly isFinal: boolean }) {
  const t = useT();
  let status: ReactNode;
  if (match.isLive) {
    status = (
      <span className="inline-flex items-center gap-1 font-bold uppercase text-live">
        <span className="live-dot inline-block size-1.5 rounded-full" />
        {t('tv.live')}
      </span>
    );
  } else if (match.thirdPlace) {
    status = <MatchKindTag groupId="" roundName="3rd place" className="text-[0.6rem]" />;
  } else {
    status = <span className="text-muted">{t(`public.status.${match.status}`)}</span>;
  }

  const ring = match.isLive
    ? 'bracket-card-live'
    : isFinal
      ? 'bracket-card-final'
      : 'bracket-card';

  return (
    <article className={`${ring} h-full overflow-hidden rounded-xl bg-surface-2 text-text`}>
      <header
        className="flex items-center justify-between px-3 text-[0.65rem] font-semibold tracking-wide"
        style={{ height: HEADER }}
      >
        <span className="tabular text-muted">M{match.number}</span>
        {status}
      </header>
      <Row side={match.a} decided={match.decided} />
      <Row side={match.b} decided={match.decided} last />
    </article>
  );
}

function Row({ side, decided, last = false }: { readonly side: BracketSide; readonly decided: boolean; readonly last?: boolean }) {
  const dim = decided && !side.won;
  return (
    <div
      className={`relative flex items-center gap-2 px-3 ${last ? '' : 'border-b border-line/70'} ${side.won ? 'bg-ok/10' : ''}`}
      style={{ height: ROW }}
    >
      {side.won && <span className="absolute inset-y-1 left-0 w-1 rounded-r bg-ok" />}
      <span
        className={`min-w-0 flex-1 truncate text-[0.8rem] ${
          side.pending ? 'italic text-muted' : side.won ? 'font-bold' : dim ? 'text-muted' : 'font-semibold'
        }`}
      >
        {side.name}
      </span>
      <span className={`tabular flex shrink-0 gap-1.5 text-[0.8rem] font-bold ${dim ? 'text-muted' : ''}`}>
        {side.live !== null ? (
          <span className="text-live">{side.live}</span>
        ) : (
          side.games.map((points, index) => <span key={index}>{points}</span>)
        )}
      </span>
    </div>
  );
}

