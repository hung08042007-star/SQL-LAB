import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'IT004 T-SQL Practice Lab (MVP)',
  description: 'Local-only stateless T-SQL practice workspace graded on real Microsoft SQL Server (QLBH).',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}
