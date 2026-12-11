import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface HeroCarouselSlide {
  readonly src: string;
  readonly alt: string;
}

const FALLBACK_SLIDES: readonly HeroCarouselSlide[] = [
  { src: '/assets/one.png', alt: 'Badminton tournament action' },
  { src: '/assets/two.png', alt: 'Badminton players on court' },
  { src: '/assets/three.png', alt: 'Badminton match rally' },
  { src: '/assets/four.png', alt: 'Badminton court at tournament' },
  { src: '/assets/five.png', alt: 'Badminton player serving' },
  { src: '/assets/six.png', alt: 'Badminton doubles match' },
  { src: '/assets/seven.png', alt: 'Badminton tournament celebration' },
  { src: '/assets/eight.png', alt: 'Badminton tournament action' },
  { src: '/assets/nine.png', alt: 'Badminton players on court' },
  { src: '/assets/ten.png', alt: 'Badminton match highlight' },
];

/**
 * The slides, served from `apps/web/public/assets`.
 *
 * There used to be an `import.meta.glob('../assets/*.png', { eager: true })` above this,
 * with these paths as a fallback. It never did anything: the glob is relative to this
 * file, so it resolved to `apps/web/src/assets`, which does not exist. The result was
 * always empty, the length check always failed, and these paths were always what got
 * used. Removed rather than repaired, because the images belong in `public/` — globbing
 * them through the bundler would inline ten multi-megabyte PNGs into the build graph for
 * no gain.
 */
const defaultSlides = FALLBACK_SLIDES;

const SWIPE_THRESHOLD = 50;
const AUTOPLAY_MS = 4000;

export function HeroCarousel({
  slides = defaultSlides,
  className = '',
}: {
  readonly slides?: readonly HeroCarouselSlide[];
  readonly className?: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const startedAt = useRef<number | undefined>(undefined);
  const elapsedBeforePause = useRef(0);

  const totalSlides = slides.length;
  const activeSlide = slides[activeIndex];

  const goTo = useCallback(
    (index: number) => {
      if (totalSlides === 0) return;
      setActiveIndex((index + totalSlides) % totalSlides);
      startedAt.current = Date.now();
      elapsedBeforePause.current = 0;
      setProgress(0);
    },
    [totalSlides],
  );

  const goNext = useCallback(() => goTo(activeIndex + 1), [activeIndex, goTo]);
  const goPrevious = useCallback(() => goTo(activeIndex - 1), [activeIndex, goTo]);

  useEffect(() => {
    if (totalSlides < 2 || isPaused) return;
    startedAt.current = Date.now();

    const timer = window.setInterval(() => {
      const start = startedAt.current;
      if (start === undefined) return;
      const elapsed = elapsedBeforePause.current + Date.now() - start;
      setProgress(Math.min(elapsed / AUTOPLAY_MS, 1));
      if (elapsed >= AUTOPLAY_MS) goNext();
    }, 50);

    return () => window.clearInterval(timer);
  }, [goNext, isPaused, totalSlides]);

  const setPaused = (paused: boolean) => {
    if (paused) {
      const start = startedAt.current;
      if (start !== undefined) {
        elapsedBeforePause.current += Date.now() - start;
        startedAt.current = undefined;
      }
    } else {
      startedAt.current = Date.now();
    }
    setIsPaused(paused);
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -SWIPE_THRESHOLD) goNext();
    if (info.offset.x > SWIPE_THRESHOLD) goPrevious();
  };

  const counter = useMemo(
    () => `${String(activeIndex + 1).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`,
    [activeIndex, totalSlides],
  );

  if (totalSlides === 0 || activeSlide === undefined) return null;

  return (
    <section
      className={`hero-dark group relative isolate overflow-hidden rounded-[24px] bg-surface-2 shadow-[0_18px_44px_rgba(0,0,0,0.22)] ${className}`}
      aria-label="Badminton highlights"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_10%,rgba(236,61,54,0.18),transparent_35%)]" />
      <div className="absolute inset-0 z-10 opacity-20 [background-image:radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.7)_1px,transparent_1px)] [background-size:22px_22px]" />

      <motion.div
        className="relative aspect-[16/9] min-h-72 overflow-hidden sm:min-h-96 lg:aspect-[21/9] lg:min-h-0"
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.12}
        onDragEnd={handleDragEnd}
      >
        <AnimatePresence initial={false} mode="sync">
          <motion.img
            key={`${activeSlide.src}-backdrop`}
            src={activeSlide.src}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 size-full scale-110 object-cover opacity-35 blur-2xl"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.35 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: 'easeInOut' }}
          />
          <motion.img
            key={activeSlide.src}
            src={activeSlide.src}
            alt={activeSlide.alt}
            loading={activeIndex === 0 ? 'eager' : 'lazy'}
            decoding="async"
            className="absolute inset-0 size-full object-contain"
            initial={{ opacity: 0, x: 36, scale: 1.04 }}
            animate={{ opacity: 1, x: 0, scale: 1.08 }}
            exit={{ opacity: 0, x: -36, scale: 1.02 }}
            transition={{ duration: 0.6, ease: 'easeInOut' }}
          />
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
        <div className="absolute inset-0 shadow-[inset_0_0_80px_rgba(0,0,0,0.25)]" />

        <div className="absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-4 p-5 pb-11 sm:p-7 sm:pb-12">
          <div>
            <p className="text-xs font-bold tracking-[0.24em] text-brand uppercase">Smash and Chill</p>
            <p className="mt-2 text-xl font-black tracking-tight text-white sm:text-3xl">Every rally matters.</p>
          </div>
          <span className="shrink-0 tabular text-sm font-bold tracking-widest text-white/80">{counter}</span>
        </div>

        <div className="pointer-events-none absolute inset-x-5 bottom-3 z-30 h-1 overflow-hidden rounded-full bg-white/20 sm:inset-x-7">
          <motion.div
            className="h-full origin-left rounded-full bg-brand shadow-[0_0_14px_rgba(236,61,54,0.8)]"
            animate={{ scaleX: progress }}
            transition={{ duration: 0.08, ease: 'linear' }}
          />
        </div>
      </motion.div>

      <div className="absolute inset-x-0 top-1/2 z-30 flex -translate-y-1/2 justify-between px-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100">
        <CarouselButton label="Previous image" onClick={goPrevious}>
          ←
        </CarouselButton>
        <CarouselButton label="Next image" onClick={goNext}>
          →
        </CarouselButton>
      </div>

      <div className="absolute bottom-5 left-1/2 z-30 flex -translate-x-1/2 gap-2" role="tablist" aria-label="Choose highlight">
        {slides.map((slide, index) => (
          <button
            key={slide.src}
            type="button"
            role="tab"
            aria-selected={index === activeIndex}
            aria-label={`Show image ${index + 1}`}
            className={`size-2 rounded-full transition-all duration-300 ${index === activeIndex ? 'w-7 bg-brand shadow-[0_0_10px_rgba(236,61,54,0.8)]' : 'bg-white/55 hover:bg-white'}`}
            onClick={() => goTo(index)}
          />
        ))}
      </div>
    </section>
  );
}

function CarouselButton({
  label,
  onClick,
  children,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-full border border-brand/50 bg-black/55 text-2xl text-brand backdrop-blur-md transition hover:bg-brand hover:text-brand-ink"
    >
      {children}
    </button>
  );
}
