import { motion } from 'framer-motion';

const trajectory = {
  left: ['-12%', '10%', '38%', '70%', '112%'],
  top: ['72%', '42%', '7%', '24%', '76%'],
  rotate: [-34, -18, 8, 34, 58],
  scale: [0.72, 0.92, 1.08, 0.98, 0.7],
};

const trajectoryTransition = {
  duration: 8,
  ease: 'easeInOut' as const,
  repeat: Infinity,
};

const sparks = [
  { delay: -0.3, size: 3 },
  { delay: -1.1, size: 2 },
  { delay: -2, size: 4 },
  { delay: -3.2, size: 2 },
  { delay: -4.4, size: 3 },
  { delay: -5.7, size: 2 },
  { delay: -6.8, size: 3 },
];

export function ShuttlecockSmash() {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
      <motion.div
        className="absolute -left-16 -top-16 size-40 rounded-full bg-brand/20 blur-3xl"
        animate={trajectory}
        transition={{ ...trajectoryTransition, duration: 8.2 }}
      />

      {Array.from({ length: 6 }, (_, index) => (
        <motion.span
          key={index}
          className="absolute left-0 top-0 h-1 rounded-full bg-brand shadow-[0_0_16px_rgba(198,255,0,0.95)]"
          style={{
            width: `${70 - index * 8}px`,
            filter: `blur(${index < 2 ? 0.5 : 1.5}px)`,
          }}
          animate={{ ...trajectory, opacity: [0, 0.7, 0.45, 0] }}
          transition={{
            ...trajectoryTransition,
            delay: -index * 0.12,
            duration: 8,
          }}
        />
      ))}

      {sparks.map((spark, index) => (
        <motion.span
          key={index}
          className="absolute left-0 top-0 rounded-full bg-white shadow-[0_0_12px_rgba(198,255,0,1)]"
          style={{ width: spark.size, height: spark.size }}
          animate={{
            ...trajectory,
            left: trajectory.left.map((value) => `calc(${value} + ${(index % 3) * 8 - 8}px)`),
            top: trajectory.top.map((value, point) => `calc(${value} + ${(point % 3) * 7 - 7}px)`),
            opacity: [0, 0.9, 0.65, 0],
            scale: [0, 1.3, 0.8, 0],
          }}
          transition={{
            ...trajectoryTransition,
            delay: spark.delay,
            duration: 8,
          }}
        />
      ))}

      <motion.div
        className="absolute left-0 top-0 grid size-14 place-items-center"
        animate={trajectory}
        transition={trajectoryTransition}
      >
        <div className="absolute size-20 rounded-full bg-brand/25 blur-xl" />
        <svg viewBox="0 0 64 64" className="relative size-12 -rotate-12 drop-shadow-[0_0_9px_rgba(198,255,0,0.95)]">
          <path
            d="M48 45C36 41 23 29 13 12c15 2 29 11 39 27l3 7-7-1Z"
            fill="#f3f8e9"
            stroke="#c6ff00"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M48 44C36 37 25 26 16 14M51 42C43 29 36 18 27 10M53 40C49 25 45 15 38 8" stroke="#0a0f00" strokeWidth="1.4" opacity=".85" />
          <path d="M49 44 31 18M49 44 22 17" stroke="#c6ff00" strokeWidth="1.2" opacity=".85" />
          <path d="M46 43c5 0 10 2 13 6l-2 7c-5 2-11 0-15-4l-1-5 5-4Z" fill="#c6ff00" stroke="#f3f8e9" strokeWidth="1.8" />
          <path d="M45 48c4 2 8 4 12 3" stroke="#0a0f00" strokeWidth="1.5" strokeLinecap="round" opacity=".8" />
        </svg>
      </motion.div>
    </div>
  );
}
