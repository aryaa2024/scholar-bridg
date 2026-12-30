import type { Metadata } from 'next';
import { Figtree, Fredoka } from 'next/font/google';
import './globals.css';
import { StoreProvider } from '@/lib/store';
import { AppChrome } from '@/components/ui';
import BridgeSplash from '@/components/BridgeSplash';

const figtree = Figtree({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-sans', display: 'swap' });
const fredoka = Fredoka({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-display', display: 'swap' });

export const metadata: Metadata = {
  title: 'Scholar Bridge — Jembatan Beasiswa Siswa Jakarta',
  description: 'Platform pendaftaran beasiswa siswa SMP dan SMA/SMK di Jakarta: profil, rekomendasi, misi, brankas dokumen, dan pengingat.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className={`${figtree.variable} ${fredoka.variable}`}>
        <BridgeSplash />
        <StoreProvider>
          <AppChrome>{children}</AppChrome>
        </StoreProvider>
      </body>
    </html>
  );
}
