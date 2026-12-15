import './globals.css';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { SessionLogout } from '@/components/layout/SessionLogout';
import { AuthProvider } from '@/hooks/useAuth';
import { Toaster } from 'react-hot-toast';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Divvy - Divisão de Despesas',
  description: 'Gerencie despesas em grupo sem complicações',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className={inter.className}>
        <AuthProvider>
          <SessionLogout />
          {children}
          <Toaster position="top-right" toastOptions={{ duration: 4000 }} />
        </AuthProvider>
      </body>
    </html>
  );
}
