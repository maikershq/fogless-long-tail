import type { ReactNode } from 'react';
import type { Source } from '@/lib/source';
import { cn } from '@/lib/cn';
import { SourceTag } from './SourceTag';

/** Sharp-cornered raised surface with a label row (Maikers kit: corners are sharp or fully round). */
export function Panel({
  title,
  source,
  sourceDetail,
  actions,
  children,
  className,
  bodyClassName,
  delay = 0,
}: {
  title?: string;
  source?: Source;
  sourceDetail?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  delay?: number;
}) {
  return (
    <section
      className={cn('panel animate-fog-lift', className)}
      style={delay ? { animationDelay: `${delay}ms` } : undefined}
    >
      {(title || source || actions) && (
        <header className="hairline-b flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
          {title && <h2 className="label text-cream">{title}</h2>}
          {source && <SourceTag source={source} detail={sourceDetail} />}
          <div className="ml-auto flex items-center gap-2">{actions}</div>
        </header>
      )}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="label text-[10px] text-ash">{label}</div>
      <div className="num mt-1 truncate text-xl text-cream">{value}</div>
      {sub && <div className="mt-0.5 truncate text-xs text-ash">{sub}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('fog-skeleton h-4', className)} />;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1 py-6">
      <div className="label text-ash">{title}</div>
      {children && <p className="max-w-prose text-sm text-ash">{children}</p>}
    </div>
  );
}

export function ErrorState({ title = 'Source unavailable', message }: { title?: string; message: string }) {
  return (
    <div role="status" className="flex items-start gap-3 py-4">
      <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-stop" />
      <div>
        <div className="label text-cream">{title}</div>
        <p className="mt-1 text-sm text-ash">{message}</p>
      </div>
    </div>
  );
}

export function Chip({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'gold' | 'ok' | 'warn' | 'stop';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'label inline-flex items-center rounded-full px-2.5 py-1 text-[10px]',
        tone === 'neutral' && 'border border-slate text-cream',
        tone === 'gold' && 'bg-gold text-ink',
        tone === 'ok' && 'bg-ok text-ink',
        tone === 'warn' && 'bg-warn text-ink',
        tone === 'stop' && 'bg-stop text-white',
        className,
      )}
    >
      {children}
    </span>
  );
}
