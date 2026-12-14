import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';

export const SITE_NAME = 'Fogless by Maikers';
export const SITE_DESCRIPTION =
  'Search any Solana wallet, token, transaction or program, or just ask a question. Every answer comes with the transactions that prove it.';
export const OG_LOCALE = 'en_US';
export const X_HANDLE = '@TheMaikers';
export const OG_IMAGE_ALT = 'Fogless by Maikers: ask Solana anything, every answer comes with receipts.';

/**
 * The social card, at the size both X and Facebook ask for.
 *
 * It is declared on every page instead of relying on a colocated `opengraph-image` file: a page
 * that sets `openGraph` at all drops the inherited file image, so the preview would go blank on
 * any page with its own title. Source lives in `scripts/og-card.html`.
 */
export const OG_IMAGE = {
  url: '/og/fogless-og.png',
  width: 1200,
  height: 630,
  alt: OG_IMAGE_ALT,
  type: 'image/png',
} as const;

const X_CARD: Metadata['twitter'] = {
  card: 'summary_large_image',
  site: X_HANDLE,
  creator: X_HANDLE,
};

type PageMeta = {
  title: string;
  description: string;
  /** Path under the site root. Used for both the canonical URL and `og:url`. */
  path: string;
  /** Set false for pages that should stay out of search, such as the watchlist. */
  index?: boolean;
};

/**
 * Metadata for one page: canonical, Open Graph and Twitter all describe the same thing.
 *
 * Every page declares the card image itself, so a shared dossier previews with its own title
 * instead of the site's. See `OG_IMAGE` for why this is not a colocated image file.
 */
export function pageMetadata({ title, description, path, index = true }: PageMeta): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    ...(index ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      type: 'website',
      title,
      description,
      url: path,
      siteName: SITE_NAME,
      locale: OG_LOCALE,
      images: [OG_IMAGE],
    },
    twitter: { ...X_CARD, title, description, images: [OG_IMAGE] },
  };
}

export const ROOT_METADATA: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: '%s · Fogless' },
  description: SITE_DESCRIPTION,
  applicationName: 'Fogless',
  authors: [{ name: 'Maikers', url: 'https://maikers.com' }],
  creator: X_HANDLE,
  publisher: 'Maikers',
  category: 'technology',
  alternates: { canonical: '/' },
  referrer: 'origin-when-cross-origin',
  formatDetection: { telephone: false, address: false, email: false },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.svg',
    apple: [{ url: '/brand/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Fogless', statusBarStyle: 'black-translucent' },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  openGraph: {
    type: 'website',
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    url: '/',
    siteName: SITE_NAME,
    locale: OG_LOCALE,
    images: [OG_IMAGE],
  },
  twitter: { ...X_CARD, title: SITE_NAME, description: SITE_DESCRIPTION, images: [OG_IMAGE] },
};
