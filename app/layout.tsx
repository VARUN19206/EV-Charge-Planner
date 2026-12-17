import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EV Charge Planner – Cheapest-path charging planner (UCS)',
  description: 'Agentic AI planner that finds the cheapest EV charging stops using Uniform Cost Search. Assessment Group 12.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
