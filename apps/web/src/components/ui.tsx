import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import { Link } from 'react-router';

/**
 * The shared component kit.
 *
 * Before this, every screen hand-rolled its own borders, paddings and button styles, so
 * the app looked like six different apps and native selects rendered as pale system boxes
 * on a dark page. One kit, used everywhere, is the fix.
 *
 * Sizes are deliberate: anything a referee taps is at least 64px tall, anything an admin
 * taps is at least 44px, which is the smallest target that is comfortable on a phone.
 */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg' | 'tap';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-brand text-brand-ink hover:bg-brand/90 font-semibold shadow-[0_0_24px_color-mix(in_srgb,var(--color-brand)_20%,transparent)] hover:shadow-[0_0_34px_color-mix(in_srgb,var(--color-brand)_38%,transparent)]',
  secondary: 'bg-surface-3/80 text-text hover:bg-line border border-line hover:border-brand/40',
  ghost: 'text-text hover:bg-surface-2 border border-transparent hover:border-line',
  danger: 'bg-danger/15 text-danger border border-danger/40 hover:bg-danger/25',
};

const SIZES: Record<Size, string> = {
  md: 'min-h-11 px-4 text-sm',
  lg: 'min-h-13 px-5 text-base',
  tap: 'min-h-tap px-5 text-[clamp(1rem,3.5vw,1.25rem)]',
};

const base =
  'inline-flex items-center justify-center gap-2 rounded-xl transition-all duration-250 hover:scale-[1.02] ' +
  'disabled:opacity-40 disabled:pointer-events-none';

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly variant?: Variant;
  readonly size?: Size;
}) {
  return <button className={`${base} ${VARIANTS[variant]} ${SIZES[size]} ${className}`} {...rest} />;
}

/** A link that looks like a button, for navigation rather than an action. */
export function ButtonLink({
  to,
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
}: {
  readonly to: string;
  readonly variant?: Variant;
  readonly size?: Size;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <Link to={to} className={`${base} ${VARIANTS[variant]} ${SIZES[size]} ${className}`}>
      {children}
    </Link>
  );
}

const control =
  'w-full rounded-xl border border-line bg-surface-2/80 px-3 text-text placeholder:text-muted transition-colors focus:border-brand/60 ' +
  'min-h-12';

export function Input({ className = '', ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${control} ${className}`} {...rest} />;
}

/** The `ui` class is what index.css restyles; without it the browser default returns. */
export function Select({ className = '', children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`ui ${control} ${className}`} {...rest}>
      {children}
    </select>
  );
}

/** A labelled control, with room for a hint and an error under it. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string | null;
  readonly children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-muted">{label}</span>
      {children}
      {hint !== undefined && (error === null || error === undefined) && (
        <span className="text-sm text-muted">{hint}</span>
      )}
      {error !== null && error !== undefined && error !== '' && (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      )}
    </label>
  );
}

export function Card({
  className = '',
  children,
}: {
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={`glass-card animate-fade-up rounded-2xl border p-4 ${className}`}>
      {children}
    </div>
  );
}

type Tone = 'neutral' | 'brand' | 'ok' | 'warn' | 'danger' | 'teal';

const TONES: Record<Tone, string> = {
  neutral: 'bg-surface-3 text-muted',
  brand: 'bg-brand/15 text-brand',
  ok: 'bg-ok/15 text-ok',
  warn: 'bg-warn/15 text-warn',
  danger: 'bg-danger/15 text-danger',
  teal: 'bg-teal-bright/15 text-teal-bright',
};

export function Badge({
  tone = 'neutral',
  children,
}: {
  readonly tone?: Tone;
  readonly children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

/** A page title with optional context above it and actions beside it. */
export function PageHeader({
  title,
  above,
  sub,
  actions,
}: {
  readonly title: string;
  readonly above?: ReactNode;
  readonly sub?: ReactNode;
  readonly actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {above !== undefined && <div className="mb-1 text-sm text-muted">{above}</div>}
        <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">{title}</h1>
        {sub !== undefined && <div className="mt-1 text-muted">{sub}</div>}
      </div>
      {actions !== undefined && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/** A section heading, used everywhere so sections look alike. */
export function SectionTitle({ children }: { readonly children: ReactNode }) {
  return (
    <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">{children}</h2>
  );
}

/** What a screen shows when there is nothing yet: never a blank area (UI_SPEC.md). */
export function Empty({ children }: { readonly children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface-2/50 px-4 py-6 text-center text-muted">
      {children}
    </div>
  );
}

/** A row of filter chips, which several screens were each drawing differently. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  readonly options: readonly { readonly value: T; readonly label: string; readonly badge?: number }[];
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          className={`min-h-11 rounded-full px-4 text-sm font-medium transition-colors ${
            value === option.value
              ? 'bg-brand text-brand-ink'
              : 'border border-line bg-surface-2 text-muted hover:text-text'
          }`}
        >
          {option.label}
          {option.badge !== undefined && option.badge > 0 && (
            <span className="ml-1.5 tabular">{option.badge}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/** The club mark, used in headers and on the landing page. */
export function Logo({ size = 36 }: { readonly size?: number }) {
  return (
    <img
      src="/logo.jpeg"
      alt="Smash and Chill"
      width={size}
      height={size}
      className="rounded-full border border-brand/40 bg-surface-2 object-cover object-center shadow-[0_0_24px_color-mix(in_srgb,var(--color-brand)_14%,transparent)]"
      style={{ width: size, height: size }}
    />
  );
}
