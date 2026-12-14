import Link from 'next/link';
import type { ReactNode } from 'react';
import { CoinGeckoAttribution } from '@/components/brand/CoinGeckoAttribution';

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="hairline-b sticky top-0 z-30 bg-ink/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/long-tail" className="font-mono text-sm font-semibold tracking-wider text-cream uppercase">
            Fogless
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-4 text-xs text-ash">
            <Link href="/long-tail" className="transition-colors hover:text-gold">
              Long tail
            </Link>
            <Link href="/price-check" className="transition-colors hover:text-gold">
              Price check
            </Link>
            <Link href="/api/long-tail?format=md" className="transition-colors hover:text-gold">
              Markdown
            </Link>
            <Link href="/mcp" className="transition-colors hover:text-gold">
              MCP
            </Link>
            <Link href="/llms.txt" className="transition-colors hover:text-gold">
              llms.txt
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">{children}</main>
      <footer className="hairline-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5">
          <p className="text-xs text-ash">
            Every number carries its source. Fogless never invents prices or offers trade advice.
          </p>
          <CoinGeckoAttribution />
        </div>
      </footer>
    </div>
  );
}

export function PageHeader({
  kind,
  title,
  children,
  actions,
}: {
  kind: string;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex animate-fog-lift flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="label text-gold">{kind}</div>
        <h1 className="num mt-1 text-lg break-all text-cream sm:text-2xl">{title}</h1>
        {children && <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
