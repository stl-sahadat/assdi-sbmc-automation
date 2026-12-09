import './globals.css';
import type { Metadata } from 'next';
import { Toaster } from 'react-hot-toast';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { AuthProvider } from '@/contexts/AuthContext';

export const metadata: Metadata = {
  title: 'As-Sunnah Skill Development Institute | SBMC Automation System',
  description: 'Centralized Academic, Learning Progress, Residential & Double-Approval Management System for SBMC',
  icons: {
    icon: '/icon-192.png',
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/SolaimanLipi-Regular.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/PlusJakartaSans-Variable.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen bg-[#F3F7F5] text-slate-900 antialiased" suppressHydrationWarning>
        <LanguageProvider>
          <AuthProvider>
            {children}
            <Toaster
              position="bottom-right"
              toastOptions={{
                duration: 3400,
                style: {
                  borderRadius: '14px',
                  background: '#0B4D2C',
                  color: '#FFFFFF',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  fontSize: '13px',
                },
              }}
            />
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
