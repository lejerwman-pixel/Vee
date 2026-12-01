import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'WAMATHOMO Control Centre',
  description: 'VIĶI VPN account, device, configuration and usage management.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
