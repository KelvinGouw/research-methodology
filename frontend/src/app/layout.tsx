import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AI-Assisted Programming Research',
  description: 'Research experiment: The Impact of AI-Assisted Programming on Developer Productivity and Debugging Performance',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
