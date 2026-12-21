import type { ProjectStatus } from '@shared/types'
import { cx } from '../../lib/format'
import { STATUS_META } from '../../lib/status-meta'

export function StatusBadge({ status, className }: { status: ProjectStatus; className?: string }) {
  const meta = STATUS_META[status]
  return (
    <span
      className={cx(
        'inline-flex h-7 items-center gap-2 whitespace-nowrap rounded-full border px-3 font-display text-[13px] font-bold tracking-[0.08em]',
        meta.tone,
        className
      )}
    >
      <span className={cx('size-1.5 rounded-full', meta.dot)} />
      {meta.text}
    </span>
  )
}

/** An installed add-on that has to be removed (compatibility): the update badge's look, in red. */
export function RemovalBadge({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex h-7 items-center gap-2 whitespace-nowrap rounded-full border px-3 font-display text-[13px] font-bold tracking-[0.08em]',
        'border-tekken-400/60 bg-tekken-500/15 text-tekken-400 shadow-[0_0_18px_-4px_rgba(239,59,79,0.6)]',
        className
      )}
    >
      <span className="size-1.5 animate-pulse rounded-full bg-tekken-400" />
      REMOVAL NEEDED
    </span>
  )
}

/**
 * Badge for projects the hub lists but does not install: announced ones, ones
 * built by hand, and ones with no version for this OS (`unavailable`, with `os`).
 */
export function ListingBadge({ kind, accent, os, className }: { kind: 'coming-soon' | 'manual' | 'unavailable'; accent?: string; os?: string; className?: string }) {
  const base =
    'inline-flex h-7 items-center gap-2 whitespace-nowrap rounded-full border px-3 font-display text-[13px] font-bold tracking-[0.08em]'
  if (kind === 'coming-soon') {
    const c = accent ?? '#a1a1aa'
    return (
      <span className={cx(base, className)} style={{ borderColor: `${c}80`, background: `${c}1f`, color: c }}>
        <span className="size-1.5 animate-pulse rounded-full" style={{ background: c }} />
        COMING SOON
      </span>
    )
  }
  if (kind === 'unavailable') {
    return (
      <span className={cx(base, 'border-amber-500/40 bg-amber-500/10 text-amber-300', className)}>
        <span className="size-1.5 rounded-full bg-amber-400" />
        NOT AVAILABLE FOR {(os ?? 'this system').toUpperCase()}
      </span>
    )
  }
  return (
    <span className={cx(base, 'border-zinc-500/50 bg-zinc-400/10 text-zinc-300', className)}>
      <span className="size-1.5 rounded-full bg-zinc-400" />
      BUILD FROM SOURCE
    </span>
  )
}
