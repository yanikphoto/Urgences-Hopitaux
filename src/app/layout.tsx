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
    "Temps d'attente en direct dans les urgences du Québec. Live Quebec ER wait times. Information seulement — composez le 911 en cas d'urgence.",
  applicationName: "Urgences QC",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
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
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBF9F6" },
    { media: "(prefers-color-scheme: dark)", color: "#0F2A32" },
  ],
};

const themeInitScript = `
(function() {
  try {
    var pref = null;
    try { pref = localStorage.getItem('qc_er_theme'); } catch (e) {}
    var deviceDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    // Saved choice wins; legacy 'system'/'auto' or no choice follows the device.
    var isDark = pref === 'dark' ? true : pref === 'light' ? false : deviceDark;
    document.documentElement.classList.toggle('dark', isDark);
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      metas[i].removeAttribute('media');
      metas[i].setAttribute('content', isDark ? '#0F2A32' : '#FBF9F6');
    }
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
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased selection:bg-[#19A89D]/20">
        {children}
      </body>
    </html>
  );
}
