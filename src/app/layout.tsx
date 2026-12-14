import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Fogless — Long tail Solana price study',
  description:
    'The newest Solana tokens priced by two independent sources (CoinGecko onchain API and Jupiter), with divergence and pool depth checks.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-ink text-cream antialiased">{children}</body>
    </html>
  );
}
