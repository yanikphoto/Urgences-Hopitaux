import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Urgences Québec | Temps d'attente en direct",
  description:
    "Consultez en temps réel le temps d'attente estimé dans les 120 salles d'urgence du Québec. Triez par proximité ou par temps d'attente.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Urgences QC",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBF9F6" },
    { media: "(prefers-color-scheme: dark)", color: "#0F2A32" },
  ],
};

const themeInitScript = `
(function() {
  try {
    var pref = localStorage.getItem('qc_er_theme') || 'system';
    var isDark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (isDark) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning className={inter.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased selection:bg-[#19A89D]/20">
        {children}
      </body>
    </html>
  );
}
